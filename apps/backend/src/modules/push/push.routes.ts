import { Router, type Request } from "express";
import {
  UpdateNotificationPreferencesSchema,
  WebPushSubscriptionRequestSchema,
  WebPushUnsubscribeRequestSchema,
} from "@sportdesk/contracts";
import type { SportDeskAuthService } from "../auth/auth.service.js";
import { AuthError } from "../auth/auth.service.js";
import type { SportDeskPushService } from "./push.service.js";

async function currentUser(request: Request, auth: SportDeskAuthService) {
  const token = request.get("authorization")?.match(/^Bearer ([A-Za-z0-9._~-]+)$/)?.[1];
  if (!token) throw new AuthError(401, "UNAUTHENTICATED", "Authentication is required.");
  const user = await auth.authenticate(token);
  if (!user) throw new AuthError(401, "UNAUTHENTICATED", "Authentication is required.");
  return user;
}

export function createPushRouter(options: {
  auth: SportDeskAuthService;
  push: SportDeskPushService;
}) {
  const router = Router();

  router.get("/push/web/config", async (request, response) => {
    await currentUser(request, options.auth);
    response.status(200).json({ data: options.push.config() });
  });

  router.put("/push/subscriptions", async (request, response) => {
    const user = await currentUser(request, options.auth);
    const input = WebPushSubscriptionRequestSchema.parse(request.body);
    await options.push.subscribe({ ...input, academyId: user.academyId, userId: user.id });
    response.status(200).json({ data: { subscribed: true } });
  });

  // The endpoint is a bearer-like capability URL, so it travels in the body, not the query string.
  router.post("/push/subscriptions/status", async (request, response) => {
    const user = await currentUser(request, options.auth);
    const input = WebPushUnsubscribeRequestSchema.parse(request.body);
    const subscribed = await options.push.isSubscribed({
      ...input,
      academyId: user.academyId,
      userId: user.id,
    });
    response.status(200).json({ data: { subscribed } });
  });

  router.delete("/push/subscriptions", async (request, response) => {
    const user = await currentUser(request, options.auth);
    const input = WebPushUnsubscribeRequestSchema.parse(request.body);
    await options.push.unsubscribe({ ...input, academyId: user.academyId, userId: user.id });
    response.status(200).json({ data: { subscribed: false } });
  });

  router.get("/push/preferences", async (request, response) => {
    const user = await currentUser(request, options.auth);
    response.status(200).json({ data: await options.push.getPreferences(user.academyId, user.id) });
  });

  router.put("/push/preferences", async (request, response) => {
    const user = await currentUser(request, options.auth);
    const changes = UpdateNotificationPreferencesSchema.parse(request.body);
    response
      .status(200)
      .json({ data: await options.push.updatePreferences(user.academyId, user.id, changes) });
  });

  return router;
}
