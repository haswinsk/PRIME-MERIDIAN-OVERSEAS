export type Visa = {
  key: string; label: string; overview: string; eligibility: string; officialUrl: string;
  documents: string[]; steps: string[]; processingText: string; processingSource: string; verifiedAt: string; published: boolean;
};

export type Country = {
  _id?: string; name: string; slug: string; code: string; geoId: string; region: string; latitude: number; longitude: number;
  image: string; imageAlt: string; intro: string; officialUrl: string; featured: boolean; published: boolean; visas: Visa[];
};

export type Site = {
  heroLead: string; heroEmphasis: string; heroDescription: string; serviceDescription: string; contactHeading: string; contactDescription: string;
  aboutOverview: string; aboutMission: string; aboutVision: string; aboutApproach: string; aboutWhyChoose: string;
  contactEmail: string; contactPhone: string; whatsappNumber: string; officeAddress: string; businessHours: string;
  socialLinks: { label: string; url: string }[];
  faqs: { question: string; answer: string }[];
  testimonials: { quote: string; name: string; description: string }[];
};

export type Catalog = { countries: Country[]; site: Site; channels?: { whatsapp?: string; email?: string; phone?: string; address?: string; businessHours?: string; socialLinks?: Site['socialLinks'] } };
export type User = { _id: string; name: string; email: string; phone?: string; role: 'customer' | 'admin'; active: boolean; createdAt?: string };
export type Note = { text: string; createdAt: string };
export type Enquiry = {
  _id: string; reference: string; fullName: string; email: string; phone: string; currentCountry: string;
  nationality?: string; destinationCountry: string; visaCategory: string; travellerCount?: number; travelPurpose: string; travelDate?: string; message?: string;
  status: string; createdAt: string; customer?: string; notes?: Note[]; notification?: string;
};
export type DocumentRequest = { _id: string; title: string; description?: string; document?: { mime: string; size: number; uploadedAt: string } };
export type Application = {
  _id: string; reference: string; customer: string; enquiry?: string; destinationCountry: string; visaCategory: string;
  status: string; createdAt: string; updatedAt: string; history: { status: string; createdAt: string }[];
  customerUpdates?: { message: string; createdAt: string }[];
  appointment?: { at: string; location: string; note?: string }; documentRequests: DocumentRequest[]; notes?: Note[];
};
export type Notification = { _id: string; message: string; read: boolean; createdAt: string };

export const BRAND = 'PRIME MERIDIAN OVERSEAS';
export const DISCLAIMER = 'Visa decisions are made by the relevant government authorities. PRIME MERIDIAN OVERSEAS does not issue visas and cannot guarantee approval.';
export const APPLICATION_STATUSES = ['Enquiry Received', 'Consultation Scheduled', 'Documents Pending', 'Documents Under Review', 'Application Preparation', 'Under Review', 'Submitted to Relevant Authority', 'Decision Received', 'Completed'];
export const ENQUIRY_STATUSES = ['New', 'Contacted', 'Consultation Scheduled', 'Closed'];