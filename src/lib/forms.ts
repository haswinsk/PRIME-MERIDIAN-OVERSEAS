import { z } from 'zod';

export const email = z.string().trim().email('Enter a valid email address.').max(254);
export const name = z.string().trim().min(2, 'Enter your full name.').max(90);
export const password = z.string().min(12, 'Use at least 12 characters.').refine(value => new TextEncoder().encode(value).length <= 72, 'Use a password no longer than 72 UTF-8 bytes.');
export const phone = z.string().trim().regex(/^\+?[0-9][0-9 ().-]{5,24}$/, 'Enter a valid phone number with country code.').refine(value => value.replace(/\D/g, '').length >= 7, 'Enter at least 7 digits.');
export const internationalPhone = z.string().trim().regex(/^\+[1-9][0-9 ().-]{5,24}$/, 'Include your country calling code, for example +1.')
  .refine(value => value.replace(/\D/g, '').length >= 7, 'Enter at least 7 digits.')
  .refine(value => value.replace(/\D/g, '').length <= 15, 'Enter a number with no more than 15 digits.');
export const travelPurposes = ['Holiday or family visit', 'Tourism or sightseeing', 'Other / not sure'] as const;
const validTravelPurposes: ReadonlySet<string> = new Set(travelPurposes);
export const today = () => {
  const date = new Date();
  return new Date(date.valueOf() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const enquirySchema = z.object({
  fullName: name,
  email,
  phone: internationalPhone,
  nationality: z.string().trim().min(2, 'Enter your nationality.').max(80),
  currentCountry: z.string().trim().min(2, 'Enter your current country.').max(80),
  destinationCountry: z.string().min(1, 'Select a destination.'),
  visaCategory: z.literal('tourist'),
  travellerCount: z.number({ error: 'Enter a valid number of travellers.' }).int().min(1, 'At least one traveller is required.').max(20, 'Contact us for groups larger than 20 travellers.'),
  travelPurpose: z.string().min(1, 'Select a travel purpose.').refine(value => validTravelPurposes.has(value), 'Select a tourist travel purpose.'),
  travelDate: z.union([z.literal(''), z.iso.date().refine(value => value >= today(), 'Choose today or a future date.')]),
  message: z.string().trim().max(1500, 'Keep your message under 1,500 characters.'),
  consent: z.boolean().refine(value => value, 'Confirm that we may contact you about this enquiry.'),
  website: z.literal('').default(''),
});