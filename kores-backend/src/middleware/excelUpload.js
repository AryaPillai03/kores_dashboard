import path from 'node:path';
import multer from 'multer';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: process.env.VERCEL ? 4 * 1024 * 1024 : 15 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!['.xls', '.xlsx'].includes(extension)) return callback(new Error('Upload an .xls or .xlsx workbook.'));
    callback(null, true);
  },
});

export function receiveWorkbook(req, res, next) {
  upload.single('file')(req, res, error => {
    if (!error) return next();
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const maxSize = process.env.VERCEL ? '4 MB' : '15 MB';
    return res.status(status).json({ message: status === 413 ? `Workbook must be ${maxSize} or smaller.` : error.message || 'Invalid workbook upload.' });
  });
}
