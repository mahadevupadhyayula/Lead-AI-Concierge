import { WorkflowAuditConcierge } from './index.js';
import config from '../../../configs/workflow-audit.json' with { type: 'json' };

const concierge = document.querySelector<WorkflowAuditConcierge>('workflow-audit-concierge');
if (concierge) concierge.config = config;
