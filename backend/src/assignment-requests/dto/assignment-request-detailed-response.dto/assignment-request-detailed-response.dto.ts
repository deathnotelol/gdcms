import { AssignmentRequestResponseDto } from '../assignment-request-response.dto/assignment-request-response.dto';

/**
 * Authoritative detail projection for official approval evidence.
 *
 * Never derive this from a generic assignment-request list/self/detail
 * response: only the dedicated evidence endpoint, after role and scope checks,
 * may map a request into this DTO.
 */
export interface AssignmentRequestDetailedResponseDto extends AssignmentRequestResponseDto {
  approval_evidence: string | null;
}
