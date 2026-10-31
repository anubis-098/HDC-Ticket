export interface Option {
  id: string;
  name: string;
  key?: string;
}
export interface CategoryOption extends Option {
  approver?: { id: string; fullName: string; email: string | null } | null;
  approvalPolicy?: string;
  approvalMethod?: string;
  approvalInstructions?: string;
  approverId?: string | null;
  parentId: string | null;
  sortOrder: number;
}
export interface TicketDraft {
  approverEmail: string;
  approvalMethod: string;
  employeeId: string;
  siteId: string;
  businessUnitId: string;
  departmentId: string;
  categoryId: string;
  requesterName: string;
  requesterPhone: string;
  requesterEmail: string;
  title: string;
  description: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  location: string;
  website: string;
}
export interface Receipt {
  categoryPath?: string;
  ticketNumber: string;
  createdAt: string;
}
export const emptyDraft: TicketDraft = {
  approverEmail: '',
  approvalMethod: '',
  employeeId: '',
  siteId: '',
  businessUnitId: '',
  departmentId: '',
  categoryId: '',
  requesterName: '',
  requesterPhone: '',
  requesterEmail: '',
  title: '',
  description: '',
  priority: 'MEDIUM',
  location: '',
  website: '',
};
