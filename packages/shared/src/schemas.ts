import { z } from 'zod';
import { LIMITS, STORAGE_PROVIDERS } from './constants.js';
import { isValidAccessCodeFormat } from './access-code.js';

export const numericPinSchema = z
  .string()
  .regex(
    new RegExp(`^[0-9]{${LIMITS.MIN_PIN_LENGTH},${LIMITS.MAX_PIN_LENGTH}}$`),
    `PIN must be ${LIMITS.MIN_PIN_LENGTH}–${LIMITS.MAX_PIN_LENGTH} digits`,
  );

export const accessCodeInputSchema = z
  .string()
  .min(1, 'Access code is required')
  .max(64, 'Access code is too long')
  .refine(isValidAccessCodeFormat, 'Enter a valid 16-character DropCode access code');

export const declaredFileSchema = z.object({
  originalFilename: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(255).default('application/octet-stream'),
  sizeBytes: z.number().int().min(1).max(LIMITS.MAX_TRANSFER_BYTES),
});

export const createTransferSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    provider: z.enum(STORAGE_PROVIDERS),
    pinEnabled: z.boolean().default(false),
    pin: numericPinSchema.optional(),
    noLimit: z.boolean().default(false),
    receiverLimit: z
      .number()
      .int()
      .min(LIMITS.MIN_RECEIVER_LIMIT)
      .max(LIMITS.MAX_RECEIVER_LIMIT)
      .optional(),
    files: z
      .array(declaredFileSchema)
      .min(1, 'Add at least one file')
      .max(LIMITS.MAX_FILES_PER_TRANSFER, `Maximum ${LIMITS.MAX_FILES_PER_TRANSFER} files per transfer`),
  })
  .superRefine((data, ctx) => {
    if (data.pinEnabled && !data.pin) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['pin'],
        message: 'Provide a numeric PIN when PIN protection is enabled',
      });
    }
    if (!data.noLimit && data.receiverLimit === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['receiverLimit'],
        message: 'Choose 1–5 receivers or select No limit',
      });
    }
    const totalBytes = data.files.reduce((sum, f) => sum + f.sizeBytes, 0);
    if (totalBytes > LIMITS.MAX_TRANSFER_BYTES) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['files'],
        message: 'Total transfer size cannot exceed 5 GB',
      });
    }
  });

export const receiveLookupSchema = z.object({
  accessCode: accessCodeInputSchema,
});

export const verifyPinSchema = z.object({
  pin: numericPinSchema,
});

export const storageStatusResponseSchema = z.object({
  googleDrive: z.object({
    configured: z.boolean(),
    connected: z.boolean(),
    status: z.enum(['connected', 'revoked', 'error']).nullable(),
    email: z.string().nullable(),
  }),
  r2: z.object({
    configured: z.boolean(),
    available: z.boolean(),
    usedBytes: z.number().int().nonnegative(),
    capBytes: z.number().int().positive(),
  }),
});

export type CreateTransferInput = z.infer<typeof createTransferSchema>;
export type DeclaredFileInput = z.infer<typeof declaredFileSchema>;
export type StorageStatusResponse = z.infer<typeof storageStatusResponseSchema>;
