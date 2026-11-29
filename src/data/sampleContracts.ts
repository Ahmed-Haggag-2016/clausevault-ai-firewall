import type { ContractType, LegalPlaybook } from '../types/contracts';

export interface SampleContractTemplate {
  id: string;
  title: string;
  contractType: ContractType;
  summary: string;
  rawText: string;
}

export const DEFAULT_PLAYBOOK_VALUES: Omit<LegalPlaybook, 'id' | 'ownerId'> = {
  name: 'Standard Commercial Playbook',
  governingLaw: 'Delaware, USA',
  maxLiabilityCap: '12 months of fees paid',
  paymentTermsDays: 30,
  ipOwnershipStance: 'vendor_retains_background',
  autoRenewalNoticeDays: 30,
  customDirectives:
    'Flag any perpetual confidentiality on general business info, reject backdoor non-competes inside NDAs, cap indemnification at 12 months fees, and require at least 30 days notice before auto-renewal.',
};

export const SAMPLE_CONTRACTS: SampleContractTemplate[] = [
  {
    id: 'nda-project-helios',
    title: 'Mutual NDA — Project Helios',
    contractType: 'Mutual NDA',
    summary: 'Contains hidden 36-month non-solicit, perpetual confidentiality, and named executives.',
    rawText: `MUTUAL NON-DISCLOSURE AGREEMENT

This Mutual Non-Disclosure Agreement ("Agreement") is entered into as of November 18, 2026, by and between Meridian Robotics Corp., a Delaware corporation located at 450 Mission Street, Suite 1200, San Francisco, CA 94105 ("Discloser"), and Vektor BioLabs LLC, located at 88 Newbury Street, Boston, MA 02116 ("Recipient").

1. Purpose & Confidential Scope
The parties wish to explore a strategic hardware integration codenamed Project Helios (budget allocation $2,450,000) involving proprietary battery telemetry owned by Meridian Robotics Corp. Primary technical points of contact are Elena Rostova (elena.rostova@meridianrobotics.io, +1-415-555-0192) and Marcus Vance (mvance@vektorbiolabs.com, EIN 84-2938411).

2. Perpetual Confidentiality & Residuals
Recipient shall maintain all Confidential Information in strict confidence in perpetuity following expiration or termination of this Agreement. Furthermore, nothing herein shall restrict Discloser from using general ideas, concepts, or techniques retained in the unaided memories of its personnel ("Residuals").

3. Non-Solicitation & Restricted Competition
During the term of this Agreement and for a period of thirty-six (36) months thereafter, Recipient agrees not to directly or indirectly solicit, recruit, or offer competing autonomous sensor products to any customer or employee of Meridian Robotics Corp.

4. Remedies & Indemnification
Recipient agrees to indemnify and hold Discloser harmless from any and all claims, damages, and legal fees without cap or limitation arising out of any alleged breach of this Agreement.

5. Governing Law
This Agreement shall be governed by the laws of the State of New York, without regard to conflict of law principles.

IN WITNESS WHEREOF:
By: Elena Rostova, VP Corporate Development, Meridian Robotics Corp.
By: Marcus Vance, Chief Operating Officer, Vektor BioLabs LLC`,
  },
  {
    id: 'msa-nimbus-cloud',
    title: 'Enterprise SaaS MSA — Nimbus Infrastructure',
    contractType: 'Enterprise MSA',
    summary: 'Contains uncapped liability carve-out, 90-day auto-renewal lock-in, and Net 15 terms.',
    rawText: `MASTER SUBSCRIPTION SERVICES AGREEMENT

This Master Subscription Services Agreement ("MSA") is made between Nimbus Cloud Systems Inc. ("Provider"), Tax ID 91-4420198, with offices at 1201 Third Avenue, Seattle, WA 98101, and Northstar Financial Holdings Ltd. ("Customer"), represented by David Chen (dchen@northstarholdings.com, +1-212-555-0148).

1. Fees and Payment Terms
Customer shall pay an annual platform fee of $480,000 via ACH to Routing 121000358, Account 8839201442. All undisputed invoices are due within fifteen (15) days of invoice date (Net 15). Late balances accrue interest at 2.5% per month.

2. Term and Automatic Renewal
The Initial Term is twenty-four (24) months. Thereafter, this Agreement shall automatically renew for successive twenty-four (24) month periods unless Customer provides written notice of non-renewal at least ninety (90) days prior to the end of the then-current term.

3. Intellectual Property & Feedback
Customer hereby assigns to Provider all right, title, and interest in any custom integrations, workflow templates, or derivative configurations created by Customer during use of the Service.

4. Limitation of Liability
Except for Customer's payment obligations and indemnification obligations, neither party's aggregate liability shall exceed $50,000. Notwithstanding the foregoing, Customer's indemnification for data accuracy and third-party claims shall be unlimited.

5. Governing Law
This MSA is governed by the laws of the State of Texas, with exclusive venue in Travis County.

Accepted by:
Name: David Chen, General Counsel, Northstar Financial Holdings Ltd.
Attention: Priya Nair (priya.nair@nimbuscloud.ai)`,
  },
  {
    id: 'contractor-ip-kestrel',
    title: 'Contractor IP & Advisory Agreement — Kestrel AI',
    contractType: 'Contractor IP Agreement',
    summary: 'Broad prior-invention capture, SSN exposure, and unilateral termination asymmetry.',
    rawText: `INDEPENDENT CONTRACTOR & INVENTION ASSIGNMENT AGREEMENT

This Agreement is entered into between Kestrel Analytics Inc. ("Company"), 300 Congress Ave, Austin, TX 78701, and Jordan Alvarez ("Contractor"), SSN 123-45-6789, residing at 742 Evergreen Terrace, Denver, CO 80203 (jordan.alvarez.dev@gmail.com, +1-303-555-0174).

1. Compensation
Company shall pay Contractor a monthly retainer of $18,500 upon submission of approved milestones. Invoices shall be settled within sixty (60) days (Net 60).

2. Assignment of All Inventions
Contractor hereby irrevocably assigns to Company all inventions, algorithms, open-source libraries, and works of authorship conceived, developed, or reduced to practice by Contractor during the term of engagement, whether or not created during Company hours or using Company equipment, including any background tools incorporated into Deliverables.

3. Termination
Company may terminate this Agreement immediately without notice or cure period, and withhold final milestone payments pending subjective satisfaction review. Contractor must provide sixty (60) days prior written notice to terminate.

4. Governing Law
Governed by the laws of the State of California.`,
  },
  {
    id: 'offer-forte-cloud',
    title: 'Employment Offer Letter — Forte Cloud',
    contractType: 'Employment Offer Letter',
    summary: 'Tests ALL-CAPS org names, equity grants, underscore signature lines, and preserved job titles.',
    rawText: `FORTE CLOUD
CONFIDENTIAL OFFER OF EMPLOYMENT

Date: November 24, 2026
To: AbdelRahman Elposhi (abdelrahman.elposhi@example.com, +1-415-555-0188)
Work Location: 450 Mission Street, Suite 1200, San Francisco, CA 94105

Dear AbdelRahman Elposhi,

FORTE CLOUD is pleased to offer you the full-time position of Cloud Engineer, reporting directly to our Technical Manager and coordinating with our VP of Sales under the direction of our Chief Executive Officer.

1. Compensation, Bonus & Equity Grant
- Base Compensation: $165,000 per year, payable semi-monthly.
- Performance Bonus: Target annual bonus equal to 1x of your annual base salary.
- Equity Grant: Subject to Board approval, you will be granted an option to purchase 10,000 shares of FORTE CLOUD Common Stock.
- Paid Time Off & Schedule: 15 days of paid vacation annually; expected full-time schedule of 45 hours per week.

2. Proprietary Inventions & Post-Employment Non-Compete
You hereby irrevocably assign all inventions, algorithms, and background tools conceived during your employment, whether or not during working hours. For twenty-four (24) months following termination, you agree not to directly or indirectly solicit or join any competing cloud infrastructure business.

3. Confidentiality
You agree to hold all proprietary data in strict confidence in perpetuity.

ACCEPTED AND AGREED:
_____AbdelRahman Elposhi_____
Cloud Engineer

AUTHORIZED BY:
_____Tariq El-Mansoury_____
Chief Executive Officer, FORTE CLOUD`,
  },
];
