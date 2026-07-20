# IDSLog v1.1

**Investigational Drug Inventory & Dispensing Log**

A mobile-first web application for recording IDS medication dispensing without storing patient information.

## Main Features

- Medication search and dropdown selection
- Dose and dispensed quantity entry
- Automatic remaining-stock calculation
- Pharmacist name or initials
- Automatic date and time
- Medication inventory overview
- Low-stock and out-of-stock indicators
- Add new medication
- Add new supply, batch number, and expiry date
- Edit or void incorrect dispensing records
- Local audit trail
- CSV export
- Print / Save as PDF
- JSON backup and restore
- PWA support

## Deployment

Upload all files and folders in this project to the root of a GitHub repository, then deploy the repository through Vercel.

## Important

Version 1.0 stores data in the browser using `localStorage`. It is suitable for prototype and workflow testing only.

For production hospital use, the next phase should include:

- Secure database
- User authentication
- Role-based permissions
- Server-side audit logs
- Approved hospital hosting
- Formal validation and cybersecurity review


## Version 1.1 Additions

- First-time administrator password setup
- Administrator login protection
- Medication management table
- Edit medication name, dose, and low-stock threshold
- Archive and restore medications
- Permanent deletion only when there are no linked dispensing or supply records
- Medication-management actions added to the audit trail

> The local browser password is suitable for prototype testing only. Production use requires secure server-side authentication and role-based access.
