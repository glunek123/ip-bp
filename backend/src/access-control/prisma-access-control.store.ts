import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import {
  AccessControlSnapshot,
  AccessControlSnapshotReader,
  AccessControlStore,
  PermissionAction,
  PermissionScope,
} from './access-control.service';
import {
  PermissionAction as PrismaPermissionAction,
  PermissionScope as PrismaPermissionScope,
} from '../generated/prisma/enums';

const actionMap = {
  EVIDENCE_READ: 'evidence.read',
  EVIDENCE_EDIT: 'evidence.edit',
  EVIDENCE_BULK_STATUS: 'evidence.bulk-status',
  EVIDENCE_EXPORT: 'evidence.export',
  SETTLEMENT_READ: 'settlement.read',
  SETTLEMENT_TERMS_UPDATE: 'settlement.terms.update',
  SETTLEMENT_LAUNCH: 'settlement.launch',
  SETTLEMENT_LAUNCH_WITHDRAW: 'settlement.launch.withdraw',
  SETTLEMENT_BILL_CREATE: 'settlement.bill.create',
  SETTLEMENT_BILL_CANCEL: 'settlement.bill.cancel',
  FEE_READ: 'fee.read',
  FEE_CREATE: 'fee.create',
  FEE_UPDATE: 'fee.update',
  FEE_LAUNCH: 'fee.launch',
  FEE_DELETE: 'fee.delete',
  CUSTOMER_READ: 'customer.read',
  CUSTOMER_CREATE_DRAFT: 'customer.create-draft',
  CUSTOMER_EDIT_ROUTINE: 'customer.edit-routine',
  CUSTOMER_DELETE_DRAFT: 'customer.delete-draft',
  CUSTOMER_RESTORE_DRAFT: 'customer.restore-draft',
  CUSTOMER_DELETE: 'customer.delete',
  CUSTOMER_RESTORE: 'customer.restore',
  CUSTOMER_RESPONSIBLE_TRANSFER: 'customer.responsible.transfer',
  CUSTOMER_COOPERATION_PAUSE: 'customer.cooperation.pause',
  CUSTOMER_COOPERATION_TERMINATE: 'customer.cooperation.terminate',
  CUSTOMER_COOPERATION_RESUME: 'customer.cooperation.resume',
  CUSTOMER_RIGHT_ASSET_WITHDRAW: 'customer.right-asset.withdraw',
  CUSTOMER_AGREEMENT_READ: 'customer.agreement.read',
  CUSTOMER_AGREEMENT_EDIT: 'customer.agreement.edit',
  CUSTOMER_INVOICE_READ: 'customer.invoice.read',
  CUSTOMER_INVOICE_EDIT: 'customer.invoice.edit',
  CUSTOMER_SETTLEMENT_READ: 'customer.settlement.read',
  CUSTOMER_SETTLEMENT_REGISTER: 'customer.settlement.register',
  CUSTOMER_SETTLEMENT_CORRECT: 'customer.settlement.correct',
  CUSTOMER_ADMIT: 'customer.admit',
  CUSTOMER_ACCOUNT_CREATE: 'customer.account.create',
  LEAD_READ: 'lead.read',
  LEAD_CREATE: 'lead.create',
  LEAD_EDIT: 'lead.edit',
  LEAD_PUSH: 'lead.push',
  LEAD_WITHDRAW_APPLY: 'lead.withdraw.apply',
  LEAD_EVIDENCE_DECIDE: 'lead.evidence.decide',
  LEAD_EVIDENCE_CONFIRM_PROXY: 'lead.evidence.confirm.proxy',
  LEAD_REVIEW_PROXY: 'lead.review.proxy',
  LEAD_WITHDRAW_CONFIRM_PROXY: 'lead.withdraw.confirm.proxy',
  NOTARY_EVIDENCE_RECORD: 'notary.evidence.record',
  NOTARY_RECORD_CORRECT: 'notary.record.correct',
  NOTARY_UNBOX_RECORD: 'notary.unbox.record',
  NOTARY_OPENING_REVIEW: 'notary.opening.review',
  NOTARY_ISSUANCE_DECIDE: 'notary.issuance.decide',
  NOTARY_CERTIFICATE_ISSUE_PROXY: 'notary.certificate.issue.proxy',
  NOTARY_RETURN_ARCHIVE: 'notary.return.archive',
  NOTARY_LIST_EXPORT: 'notary.list.export',
  CASE_READ: 'case.read',
  CASE_EXPORT: 'case.export',
  REPORT_AMOUNT_READ: 'report.amount.read',
  REPORT_EXPORT: 'report.export',
  CASE_GROUP_CREATE: 'case.group.create',
  CASE_GROUP_DISSOLVE: 'case.group.dissolve',
  CASE_EXTERNAL_ENTRY_CREATE: 'case.external-entry.create',
  CASE_EXTERNAL_ENTRY_ARCHIVE: 'case.external-entry.archive',
  CASE_MATCH: 'case.match',
  CASE_LAWYER_ASSIGN: 'case.lawyer.assign',
  CASE_DEPARTMENT_PROXY: 'case.department.proxy',
  CASE_ROUTINE_EDIT: 'case.routine.edit',
  CASE_CLOSURE_SETTLEMENT_UPDATE: 'case.closure.settlement.update',
  CASE_CONSOLIDATE: 'case.consolidate',
  CASE_COMPLAINT_SUBMIT: 'case.complaint.submit',
  CASE_COMPLAINT_CONFIRM: 'case.complaint.confirm',
  CASE_COMPLAINT_MAIL: 'case.complaint.mail',
  CASE_FILING_SUBMIT: 'case.filing.submit',
  CASE_ACCEPTANCE_REGISTER: 'case.acceptance.register',
  CASE_ACCEPTANCE_CORRECT: 'case.acceptance.correct',
  CASE_DEFENDANT_CONTACT_UPDATE: 'case.defendant-contact.update',
  CASE_HEARING_SCHEDULE: 'case.hearing.schedule',
  CASE_HEARING_CORRECT: 'case.hearing.correct',
  CASE_JUDGMENT_REGISTER: 'case.judgment.register',
  CASE_REFUND_APPLICATION_RECORD: 'case.refund.application.record',
  CASE_REFUND_READ: 'case.refund.read',
  CASE_REFUND_RECORD: 'case.refund.record',
  CASE_REFUND_FOLLOW: 'case.refund.follow',
  CASE_REFUND_EXPORT: 'case.refund.export',
  CASE_JUDGMENT_CORRECT: 'case.judgment.correct',
  CASE_JUDGMENT_NEXT_STEP: 'case.judgment.next_step',
  CASE_JUDGMENT_NEXT_STEP_REVOKE: 'case.judgment.next_step.revoke',
  CASE_SECOND_INSTANCE_SAVE: 'case.second_instance.save',
  CASE_SECOND_INSTANCE_RESULT: 'case.second_instance.result',
  CASE_SECOND_INSTANCE_RESULT_REVOKE: 'case.second_instance.result.revoke',
  CASE_SECOND_INSTANCE_ACCEPTANCE_UPDATE:
    'case.second-instance-acceptance.update',
  CASE_EXECUTION_SUBMIT: 'case.execution.submit',
  CASE_EXECUTION_CONFIRM: 'case.execution.confirm',
  CASE_EXECUTION_MAIL: 'case.execution.mail',
  CASE_EXECUTION_FILING_SUBMIT: 'case.execution.filing.submit',
  CASE_EXECUTION_FEEDBACK_RECORD: 'case.execution.feedback.record',
  CASE_EXECUTION_FEEDBACK_CORRECT: 'case.execution.feedback.correct',
  CASE_EXECUTION_SUPPLEMENT_SUBMIT: 'case.execution.supplement.submit',
  CASE_EXECUTION_SUPPLEMENT_CORRECT: 'case.execution.supplement.correct',
  CASE_CLOSURE_RECORD: 'case.closure.record',
  CASE_CLOSURE_CORRECT: 'case.closure.correct',
  CASE_ARCHIVE: 'case.archive',
  CASE_ARCHIVE_CORRECT: 'case.archive.correct',
  CASE_EXECUTION_FINISH: 'case.execution.finish',
  CASE_EXECUTION_MAILING_CORRECT: 'case.execution.mailing.correct',
  CASE_EXECUTION_FILING_CORRECT: 'case.execution.filing.correct',
  CASE_EXECUTION_FINISH_CORRECT: 'case.execution.finish.correct',
  CLIENT_CASE_READ: 'client.case.read',
  CLIENT_CASE_COMPLAINT_MAIL: 'client.case.complaint.mail',
  CLIENT_CASE_EXECUTION_MAIL: 'client.case.execution.mail',
  NOTARY_OFFICE_MANAGE: 'notary.office.manage',
  CLIENT_LEAD_READ: 'client.lead.read',
  CLIENT_LEAD_REVIEW: 'client.lead.review',
  CLIENT_LEAD_WITHDRAW_CONFIRM: 'client.lead.withdraw.confirm',
  USER_READ: 'user.read',
  USER_MANAGE: 'user.manage',
  LAWYER_ACCOUNT_MANAGE: 'lawyer.account.manage',
  LAWYER_PROFILE_READ: 'lawyer.profile.read',
  LAWYER_PROFILE_MANAGE: 'lawyer.profile.manage',
  CASE_DELETE: 'case.delete',
  DELETION_AUDIT_READ: 'deletion.audit.read',
  AI_SETTINGS_MANAGE: 'ai.settings.manage',
  TEAM_READ: 'team.read',
  TEAM_MANAGE: 'team.manage',
  ROLE_READ: 'role.read',
  ROLE_ASSIGN: 'role.assign',
  ROLE_MANAGE: 'role.manage',
} as const satisfies Record<PrismaPermissionAction, PermissionAction>;

const scopeMap = {
  SELF: 'self',
  TEAM: 'team',
  DEPARTMENT: 'department',
} as const satisfies Record<PrismaPermissionScope, PermissionScope>;

@Injectable()
export class PrismaAccessControlStore implements AccessControlStore {
  constructor(private readonly database: DatabaseService) {}

  async loadSnapshot(
    userId: string,
    departmentId: string,
    reader?: AccessControlSnapshotReader,
  ): Promise<AccessControlSnapshot | null> {
    const user = await (reader ?? this.database).userAccount.findUnique({
      where: { id: userId },
      select: {
        active: true,
        accountType: true,
        authorizationRevision: true,
        memberships: {
          where: { departmentId, active: true },
          select: {
            id: true,
            teamId: true,
            team: { select: { status: true } },
          },
        },
        roleAssignments: {
          where: { departmentId, active: true },
          select: {
            teamId: true,
            roleTemplate: {
              select: {
                active: true,
                grants: { select: { action: true, scope: true } },
              },
            },
          },
        },
      },
    });

    if (
      user === null ||
      user.accountType !== 'INTERNAL' ||
      user.memberships.length === 0
    ) {
      return null;
    }

    return {
      active: user.active,
      authorizationRevision: user.authorizationRevision,
      ...(user.memberships[0]?.teamId === null ||
      user.memberships[0]?.teamId === undefined
        ? {}
        : {
            membershipTeamId: user.memberships[0].teamId,
            membershipTeamActive: user.memberships[0].team?.status === 'ACTIVE',
          }),
      grants: user.roleAssignments.flatMap((assignment) =>
        assignment.roleTemplate.active
          ? assignment.roleTemplate.grants.map((grant) => ({
              action: actionMap[grant.action],
              scope: scopeMap[grant.scope],
              ...(assignment.teamId === null
                ? {}
                : { teamId: assignment.teamId }),
            }))
          : [],
      ),
    };
  }
}
