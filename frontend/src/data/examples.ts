import type { OutputLanguage } from '../types/analysis';

export interface ExampleRequest {
  id: string;
  label: string;
  projectName: string;
  clientName: string;
  language: OutputLanguage;
  description: string;
}

export const EXAMPLE_REQUESTS: ExampleRequest[] = [
  {
    id: 'ecommerce-vague',
    label: 'Vague E-Commerce Request',
    projectName: 'NovaMart Storefront',
    clientName: 'Nova Retail Pvt Ltd',
    language: 'English',
    description:
      'Build a modern e-commerce website with login, payment and an admin panel. Make it attractive and finish it quickly. Customers should also be able to track their orders.',
  },
  {
    id: 'contradictory-saas',
    label: 'Contradictory SaaS Portal',
    projectName: 'PulseMetrics Portal',
    clientName: 'PulseOps Inc.',
    language: 'English',
    description:
      'We need a B2B analytics dashboard with CSV export and role-based access control for analysts and managers. The website should have five pages in total. Later in our call, marketing insisted the website must contain eight pages including pricing and case studies. Make sure the dashboard is fast, scalable, and user-friendly. Launch before 30 June, though the team also mentioned launching in 2 weeks.',
  },
  {
    id: 'kannada-grocery',
    label: 'Kannada Grocery App',
    projectName: 'Namma Kirana App',
    clientName: 'Bengaluru Fresh Mart',
    language: 'Kannada',
    description:
      'ನಮಗೆ ಆನ್‌ಲೈನ್ ದಿನಸಿ ಆರ್ಡರ್ ಮಾಡುವ ಮೊಬೈಲ್ ಆಪ್ ಬೇಕು. ಇದರಲ್ಲಿ UPI ಪೇಮೆಂಟ್ ಮತ್ತು ಆರ್ಡರ್ ಟ್ರ್ಯಾಕಿಂಗ್ ಇರಬೇಕು. ಆಪ್ ಆಕರ್ಷಕವಾಗಿ ಮತ್ತು ವೇಗವಾಗಿರಬೇಕು.',
  },
];
