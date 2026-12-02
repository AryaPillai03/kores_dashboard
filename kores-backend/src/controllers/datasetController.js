import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { writeAudit } from '../services/auditLog.js';
import { parseExcelWorkbook } from '../../../kores-dashboard/src/utils/excelParser.js';
import { normalizeShipments, calculateImportStats } from '../../../kores-dashboard/src/utils/shipmentCalculations.js';
const shipmentSchema = z.object({ id:z.string().optional(), containerNumber:z.string().nullable().optional(), billOfLading:z.string().nullable().optional(), invoiceNumber:z.string().nullable().optional(), carrier:z.string().nullable().optional(), destination:z.string().nullable().optional(), status:z.enum(['delivered','inTransit','preShipment']), isExcluded:z.boolean().optional(), isOver65Days:z.boolean().optional(), legBtoB1Days:z.number().int().nullable().optional() }).passthrough();
const uploadSchema = z.object({ fileName:z.string().min(1).max(255), shipments:z.array(shipmentSchema).min(1).max(20000), destinations:z.array(z.string()).default([]), importStats:z.object({total:z.number().int().nonnegative(),valid:z.number().int().nonnegative(),missingContainer:z.number().int().nonnegative(),duplicates:z.number().int().nonnegative(),invalidDates:z.number().int().nonnegative(),incomplete:z.number().int().nonnegative()}).optional(), warnings:z.array(z.string()).default([]) });
const asDate = value => { if (!value) return null; const date = new Date(value); return Number.isNaN(date.getTime()) ? null : date; };
export async function createDataset(req,res) {
 const parsed=uploadSchema.safeParse(req.body); if(!parsed.success) return res.status(400).json({message:'Invalid import payload.',errors:parsed.error.flatten()});
 const {fileName,shipments,destinations,importStats,warnings}=parsed.data;
 const result=await prisma.$transaction(async tx=>{
    const dataset=await tx.dataset.create({data:{fileName,recordCount:shipments.length,destinations,uploadedById:req.user.id}});
    const shipmentRows=shipments.map((s)=>({datasetId:dataset.id,sourceRecordId:s.id||null,containerNumber:s.containerNumber||null,billOfLading:s.billOfLading||null,invoiceNumber:s.invoiceNumber||null,consignee:s.consignee||null,carrier:s.carrier||null,destination:s.destination||null,status:s.status,isExcluded:Boolean(s.isExcluded),isOver65Days:Boolean(s.isOver65Days),legBtoB1Days:s.legBtoB1Days??null,portOfLoading:s.portOfLoading||s.origin||null,portOfDischarge:s.portOfDischarge||null,pickupDate:asDate(s.pickupDate),etd:asDate(s.etd),actualSailingDate:asDate(s.actualSailingDate),etaPort:asDate(s.estimatedArrivalPortDate||s.etaPort||s.estimatedArrivalDestinationDate),deliveryDate:asDate(s.deliveryDate),data:JSON.parse(JSON.stringify(s))}));
  for(let i=0;i<shipmentRows.length;i+=500) await tx.shipment.createMany({data:shipmentRows.slice(i,i+500)});
  const st=importStats||{total:shipments.length,valid:0,missingContainer:0,duplicates:0,invalidDates:0,incomplete:0};
    await tx.importLog.create({data:{datasetId:dataset.id,uploadedById:req.user.id,totalRecords:st.total,validRecords:st.valid,missingContainer:st.missingContainer,duplicates:st.duplicates,invalidDates:st.invalidDates,incomplete:st.incomplete,warnings}});
    await writeAudit(tx, req.user.id, 'dataset.created', 'dataset', dataset.id, { fileName, recordCount: shipments.length });
  return dataset;
 });
 const saved=await prisma.shipment.findMany({where:{datasetId:result.id},orderBy:{createdAt:'asc'}});
 res.status(201).json({dataset:{id:result.id,fileName:result.fileName,recordCount:result.recordCount,destinations:result.destinations,timestamp:result.createdAt},shipments:saved.map(s=>({...s.data,id:s.id,isExcluded:s.isExcluded})),importStats:importStats||null,warnings});
}
export async function uploadDataset(req,res){
 if(!req.file)return res.status(400).json({message:'Choose an .xls or .xlsx workbook.'});
 const extension=req.file.originalname.toLowerCase().split('.').pop();
 const signature=req.file.buffer.subarray(0,8);
 const validSignature=extension==='xlsx'?signature[0]===0x50&&signature[1]===0x4b:signature.equals(Buffer.from([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]));
 if(!validSignature)return res.status(400).json({message:'The uploaded file does not match an Excel workbook format.'});
 try{
  const parsed=parseExcelWorkbook(req.file.buffer);
  const shipments=normalizeShipments(parsed.shipments||[]);
  if(!shipments.length)return res.status(400).json({message:'No valid shipment records found in this workbook.'});
  req.body={fileName:req.file.originalname.split(/[\\/]/).pop().slice(0,255),shipments,destinations:(parsed.destinations||[]).map(item=>typeof item==='string'?item:item.destination).filter(Boolean),importStats:calculateImportStats(shipments),warnings:parsed.parseWarnings||[]};
  return createDataset(req,res);
 }catch(error){
  return res.status(400).json({message:'The workbook could not be parsed. Check that it is a valid KORES workbook.',detail:process.env.NODE_ENV==='production'?undefined:error.message});
 }
}
export async function listDatasets(req,res){const datasets=await prisma.dataset.findMany({orderBy:{createdAt:'desc'},select:{id:true,fileName:true,recordCount:true,destinations:true,createdAt:true,uploadedBy:{select:{name:true,email:true}}}});res.json({datasets:datasets.map(d=>({...d,timestamp:d.createdAt}))});}
export async function getDataset(req,res){const d=await prisma.dataset.findUnique({where:{id:req.params.id},include:{shipments:{orderBy:{createdAt:'asc'}},importLog:true}});if(!d)return res.status(404).json({message:'Dataset not found.'});res.json({dataset:{id:d.id,fileName:d.fileName,recordCount:d.recordCount,destinations:d.destinations,timestamp:d.createdAt,shipments:d.shipments.map(s=>({...s.data,id:s.id,isExcluded:s.isExcluded}))},importLog:d.importLog});}
export async function deleteDataset(req,res){const d=await prisma.dataset.findUnique({where:{id:req.params.id},select:{id:true,fileName:true,uploadedById:true}});if(!d)return res.status(404).json({message:'Dataset not found.'});if(req.user.role!=='ADMIN'&&d.uploadedById!==req.user.id)return res.status(403).json({message:'You can only delete datasets you uploaded.'});await prisma.$transaction(async tx=>{await writeAudit(tx,req.user.id,'dataset.deleted','dataset',d.id,{fileName:d.fileName});await tx.dataset.delete({where:{id:d.id}});});res.json({message:'Dataset deleted.'});}
