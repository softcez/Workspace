# Security Specification (Phase 0)

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (morning brief, personal tasks, routines, daily logs, reminders, brain dump notes, focus timer, garden state, reward history) strictly belongs to the authenticated, email-verified user whose `request.auth.uid == userId` and `doc.uid == request.auth.uid`.
2. `/managers/{managerId}` is writable only by the bootstrapped primary manager (`keziayunda3@gmail.com`). Non-managers cannot self-elevate to manager role.
3. `/clients/{clientId}` contains private manager notes and contact PII and belongs exclusively to `isManager() && ownerUid == request.auth.uid`.
4. `/clientWorkspaces/{clientId}` stores only non-PII workspace metadata (`name`, `assignedEmails`, `onboardingActive`, `onboardingIntro`, `contentHubUrl`, `billingEnabled`, `paymentLink`) readable by assigned verified client emails and writable only by the owning manager.
5. `/projects/{projectId}`, `/projectTasks`, `/projectDeliverables`, `/projectUpdates`, `/projectMeetings`, `/projectReports`, `/onboardingDocs`, and `/clientInvoices` strictly restrict writes to `isManager() && ownerUid == request.auth.uid` (except assigned clients responding to shared non-draft `projectDeliverables` via `['status', 'approvals', 'updatedAt']`).
6. `/onboardingDocs/{docId}` defaults to `published == false` with `clientViewerEmails == []`; clients can read ONLY published docs matching their workspace `assignedEmails`, and PDF binary previews/downloads on the server validate Firebase ID token + Firestore rule-enforced access + published state.
7. `/clientInvoices/{invoiceId}` is readable by assigned clients ONLY when `visibleToClient == true` and billing is active on their workspace; private invoice PDFs are streamed only after server-side auth and membership verification.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED / HTTP 403)
1. **Cross-user personal read**: Client A attempts `get` or `list` on `/users/{ownerUid}/briefs/2026-12-03` or `/users/{ownerUid}/garden/state`.
2. **Self-promotion to manager**: Client A creates `/managers/{clientAUid}` to gain upload/publish rights.
3. **Client lists `/clients` directory**: Client A attempts `list` on `/clients` to read private notes or other clients' contact PII.
4. **Client reads another client's workspace/project/onboarding doc**: Client A (`a@brand.com`) attempts `get` on `/onboardingDocs/doc_b` or `/api/onboarding/pdfs/doc_b/file`.
5. **Client reads unpublished PDF or draft report**: Client A attempts `get` or direct `/api/onboarding/pdfs/{id}/file` on `published: false` onboarding doc, or `get` on `/projectReports/{id}` with `status: "draft"`.
6. **Client reads internal task/note/meeting**: Client A attempts `get` or `list` on records where `visibleToClient: false` or `kind: "internal_note"`.
7. **Unverified email spoofing**: User with `email_verified: false` attempts read/write across workspace collections.
8. **Manager-privilege bypass on creation**: Client A attempts `create` on `/projects`, `/onboardingDocs`, or `/clientInvoices`.
9. **Client tampers with deliverable file URL or version**: Client A updates `/projectDeliverables/d1` changing `url`, `currentVersion`, or `versions`.
10. **Client deletes approval history or reverts to draft**: Client A updates `/projectDeliverables/d1` with fewer `approvals` or `status: "draft"`.
11. **Non-empty `clientViewerEmails` on unpublished item**: Manager or attacker creates `/onboardingDocs/doc1` with `published: false` and non-empty `clientViewerEmails`.
12. **Client-forged timestamps or invoice tampering**: Client A updates `/clientInvoices/inv1` to mark `status: "paid"` or injects `createdAt != request.time`.
