import cors from 'cors';
import express from 'express';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import applicationRoutes, {
  requirementApplicationRoutes,
} from './modules/applications/application.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import employerRoutes from './modules/employers/employer.routes.js';
import healthRoutes from './modules/health/health.routes.js';
import requirementRoutes from './modules/requirements/requirement.routes.js';
import workerRoutes from './modules/workers/worker.routes.js';
import invitationRoutes from './modules/invitations/invitation.routes.js';
import hiringRoutes from './modules/hirings/hiring.routes.js';
import negotiationRoutes from './modules/negotiations/negotiation.routes.js';
import conversationRoutes from './modules/conversations/conversation.routes.js';
import paymentRoutes from './modules/payments/payment.routes.js';


import discoveryRoutes from './modules/discovery/discovery.routes.js';
import matchingRoutes from './modules/matching/matching.routes.js';
import chatRoutes from './modules/chat/chat.routes.js';
const app = express();

app.use(cors());
app.use(express.json({
  verify(req, res, buffer) {
    if (req.originalUrl.split('?')[0] === '/api/payments/webhook') {
      req.rawBody = Buffer.from(buffer);
    }
  },
}));

app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/workers', workerRoutes);

app.use('/api/discovery', discoveryRoutes);
app.use('/api/matching', matchingRoutes);
app.use('/api/employers', employerRoutes);
app.use('/api/requirements', requirementApplicationRoutes);
app.use('/api/requirements', requirementRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/invitations', invitationRoutes);
app.use('/api/hirings', hiringRoutes);
app.use('/api/negotiations', negotiationRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/chat', chatRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
