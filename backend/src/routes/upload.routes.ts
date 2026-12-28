import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/apiResponse';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createPresignedUploadUrl, deleteS3Object } from '../services/s3.service';
import { AppError } from '../utils/AppError';

const router = Router();

const presignSchema = z.object({
  body: z.object({
    folder: z.enum(['products', 'avatars', 'stores', 'banners', 'reviews']),
    contentType: z.string().min(3),
    fileSize: z.coerce.number().int().positive(),
  }),
});

router.post(
  '/presign',
  authenticate,
  validate(presignSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await createPresignedUploadUrl({
      folder: req.body.folder,
      contentType: req.body.contentType,
      fileSize: req.body.fileSize,
      userId: req.user!.id,
    });
    sendSuccess(res, result, 'Presigned upload URL generated');
  })
);

router.delete(
  '/',
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const key = String(req.body?.key ?? '');
    if (!key || !key.includes(`/${req.user!.id}/`)) {
      throw AppError.forbidden('You can only delete your own uploaded files.');
    }
    await deleteS3Object(key);
    sendSuccess(res, null, 'File removed');
  })
);

export default router;
