import { prisma } from '../config/prisma.js';
export async function kpis(req, res) {
	const where = { isExcluded: false, ...(req.query.datasetId ? { datasetId: req.query.datasetId } : {}) };
	const rows = await prisma.shipment.findMany({ where, select: { status: true, isOver65Days: true, legBtoB1Days: true, destination: true, data: true } });
	const avg = key => {
		const values = rows.map(row => row.data?.[key]).filter(value => typeof value === 'number' && value > 0);
		return values.length ? Math.round(values.reduce((total, value) => total + value, 0) / values.length) : null;
	};
	const byDestination = {};
	for (const row of rows) if (row.destination) byDestination[row.destination] = (byDestination[row.destination] || 0) + 1;
	res.json({ kpis: {
		total: rows.length,
		delivered: rows.filter(row => row.status === 'delivered').length,
		inTransit: rows.filter(row => row.status === 'inTransit').length,
		preShipment: rows.filter(row => row.status === 'preShipment').length,
		over65DaysCount: rows.filter(row => row.isOver65Days && row.status !== 'delivered').length,
		avgTransitTime: avg('legBtoB1Days'),
		avgLegAtoB: avg('legAtoBDays'),
		avgLegBtoB1: avg('legBtoB1Days'),
		avgLegB1toC: avg('legB1toCDays'),
		avgLegAtoC: avg('legAtoCDays'),
		byDestination,
		destinations: Object.keys(byDestination),
	} });
}
export async function analytics(req, res) {
	const where = { isExcluded: false, ...(req.query.datasetId ? { datasetId: req.query.datasetId } : {}) };
	const rows = await prisma.shipment.findMany({ where, select: { carrier: true, status: true, destination: true, isOver65Days: true, legBtoB1Days: true, data: true } });
	const countBy = key => Object.entries(rows.reduce((counts, row) => {
		const value = row[key] || 'Unknown';
		counts[value] = (counts[value] || 0) + 1;
		return counts;
	}, {})).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
	const transitByDestination = rows.reduce((groups, row) => {
		if (row.destination && row.legBtoB1Days > 0) (groups[row.destination] ??= []).push(row.legBtoB1Days);
		return groups;
	}, {});
	res.json({
		carrierData: countBy('carrier'),
		statusData: [
			{ name: 'Delivered', value: rows.filter(row => row.status === 'delivered').length },
			{ name: 'In Transit', value: rows.filter(row => row.status === 'inTransit').length },
			{ name: 'Pre-shipment', value: rows.filter(row => row.status === 'preShipment').length },
		].filter(item => item.value),
		over65: rows.filter(row => row.isOver65Days && row.status !== 'delivered').length,
		transitByDestination: Object.entries(transitByDestination).map(([destination, values]) => ({ destination, avgDays: Math.round(values.reduce((total, value) => total + value, 0) / values.length) })),
	});
}
