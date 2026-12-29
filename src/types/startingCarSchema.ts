import { z } from 'zod';

export const startingCarSchema = z.object({
    odometer: z
        .string()
        .trim()
        .min(1, 'Odometer is required.')
        .refine((value) => /^\d{1,6}$/.test(value), 'Use up to 6 digits.'),
    tripMileage: z
        .string()
        .trim()
        .optional()
        .refine(
            (value) => !value || (Number.isFinite(Number(value)) && Number(value) > 0),
            'Enter a valid positive mileage.',
        ),
});

export type StartingCarFormValues = z.infer<typeof startingCarSchema>;