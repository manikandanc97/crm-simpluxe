// Barrel module preserving public API after splitting projects.ts by responsibility.
export {
  ALLOWED_MILESTONE_TRANSITIONS,
  ALLOWED_PROJECT_TRANSITIONS,
  assertProjectNotClosedForFinancialMutation,
  assertProjectRelationsBelongToTenant,
  resolveAndValidateProjectLink,
  serializeMilestone,
  serializeMoney,
  serializeProject,
  type CreateMilestoneInput,
  type CreateProjectInput,
  type EnsureProjectForWonDealInput,
  type ListProjectsQueryInput,
  type ProjectRelationValidationInput,
  type ReopenProjectInput,
  type ResolveProjectLinkInput,
  type ResolveProjectLinkResult,
  type UpdateMilestoneInput,
  type UpdateProjectInput,
} from "./projects/shared";

export {
  createProjectForTenant,
  ensureProjectForWonDeal,
  softDeleteProjectForTenant,
  updateProjectForTenant,
} from "./projects/mutations";

export {
  getProjectByIdForTenant,
  getProjectFinancialsForTenant,
  listProjectActivityForTenant,
  listProjectsForTenant,
} from "./projects/queries";

export {
  closeProjectForTenant,
  reopenProjectForTenant,
  transitionProjectStatusForTenant,
} from "./projects/lifecycle";

export {
  createProjectMilestoneForTenant,
  deleteProjectMilestoneForTenant,
  listProjectMilestonesForTenant,
  updateProjectMilestoneForTenant,
} from "./projects/milestones";
