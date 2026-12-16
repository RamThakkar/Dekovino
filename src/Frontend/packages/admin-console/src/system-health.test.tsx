import { afterEach, describe, expect, it, http, HttpResponse, screen, setupMockServer, within } from "@dekovino/testing"
import { fixtures, renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import { SystemHealthConsole } from "./SystemHealthConsole"

const Icon = () => null
const platform = ["SuperAdmin.Notifications.View", "SuperAdmin.Notifications.Edit", "SuperAdmin.Tenants.AccessAll"]
const signedIn = { accessToken: fixtures.tokens().accessToken }
const id = (n: number) => `1a2b3c4d-5e6f-0718-293a-4b5c6d7e8f${String(n).padStart(2, "0")}`
const paged = <T,>(items: T[]) => ({ items, totalCount: items.length, pageNumber: 1, pageSize: 10, totalPages: 1 })
const server = setupMockServer()
afterEach(() => { history.replaceState(null, "", "/") })

const counts = (sent: number, failed: number) => (["Email", "Sms", "WhatsApp", "Push"] as const).map(channel => ({ channel, pending: 0, sent: channel === "Email" ? sent : 0, failed: channel === "Email" ? failed : 0 }))
const failedMail = {
  id: id(50), noticeId: id(20), channel: "Email", address: "asha@example.com", state: "Failed", attempts: 5, template: null,
  lastError: "SMTP: mailbox unavailable", createdAtUtc: "2026-11-01T09:00:00Z", nextAttemptAtUtc: "2026-11-01T09:00:00Z", completedAtUtc: "2026-11-01T09:20:00Z",
}

function backend(options: { permissions: string[]; overdue?: number; health?: "Healthy" | "Unhealthy" }) {
  const calls: string[] = []
  server.use(
    http.get(`${api}/api/overview`, () => HttpResponse.json({ metrics: [{ key: "orders-awaiting", label: "Orders awaiting the client", value: 4 }], attention: [] })),
    http.get(`${api}/api/system/alerts`, () => HttpResponse.json(paged([{ id: 1, kind: "Alert", severity: "Warning", eventId: null, message: "3 message(s) are waiting too long.", source: "overdue", occurredAtUtc: "2026-11-01T09:30:00Z" }]))),
    http.get(`${api}/api/system/jobs`, () => HttpResponse.json({ available: true, problem: null, servers: [], succeeded: 120, failed: 1, processing: 0, scheduled: 4, enqueued: 0,
      recentFailures: [{ id: 7, job: "BackupVerificationJob", createdAtUtc: "2026-11-01T08:00:00Z", reason: "Snapshot not found" }], lastWorkerHeartbeatUtc: new Date().toISOString() })),
    http.get(`${api}/api/system/setup`, () => HttpResponse.json([
      { group: "Email", name: "Email provider", state: "Warning", detail: "Emails are only written to the log, not sent." },
      { group: "Safety", name: "Fixed customer sign-in code", state: "Ok", detail: "Off." }])),
    http.post(`${api}/api/system/test-email`, () => { calls.push("test-email"); return HttpResponse.json({ willSendEmail: true, message: "Queued. Check the admin contact mailbox.", noticeId: id(60) }) }),
    http.get(`${api}/api/system/activity`, () => HttpResponse.json(paged([{ id: 9, area: "dekovino-api", userId: "01a2654f-d23f-7bf2-a9d3-573269ed2c4f", action: "Updated", entity: "Client", entityId: id(3), occurredAtUtc: "2026-11-01T09:10:00Z", changed: ["Email", "Phone"], correlationId: null, userName: "Asha Patel", userRole: "Super Administrator", userContact: "asha@example.com" }]))),
    http.get(`${api}/api/system/security-events`, () => HttpResponse.json(paged([{ id: 2, kind: "Security", severity: "Warning", eventId: 1002, message: "Sign-in failed (bad_password) for user x.", source: null, occurredAtUtc: "2026-11-01T09:05:00Z" }]))),
    http.get(`${api}/api/system/client-errors`, () => HttpResponse.json(paged([]))),
    http.get(`${api}/api/auth/me`, () => HttpResponse.json(fixtures.user({ permissions: options.permissions }))),
    http.get(`${api}/api/system/health`, () => HttpResponse.json({
      status: options.health ?? "Healthy", checkedAtUtc: "2026-11-01T10:00:00Z",
      checks: [{ name: "db:CatalogueDbContext", status: "Healthy", durationMs: 12 }, { name: "redis", status: options.health ?? "Healthy", durationMs: 3 }],
    })),
    http.get(`${api}/api/notifications/deliveries/summary`, () => HttpResponse.json({
      last24Hours: counts(7, 1), last7Days: counts(40, 2), overdue: options.overdue ?? 0, oldestOverdueSinceUtc: options.overdue ? "2026-11-01T09:00:00Z" : null,
      generatedAtUtc: "2026-11-01T10:00:00Z",
    })),
    http.get(`${api}/api/notifications/deliveries`, ({ request }) => { calls.push(`list ${new URL(request.url).search}`); return HttpResponse.json(paged([failedMail])) }),
    http.post(`${api}/api/notifications/deliveries/${failedMail.id}/retry`, () => { calls.push("retry"); return HttpResponse.json({ ...failedMail, state: "Pending", attempts: 0 }) }),
  )
  return calls
}

describe("System health", () => {
  it("shows the status board, the delivery counts and the failed messages", async () => {
    const calls = backend({ permissions: ["SuperAdmin.Notifications.View"] })
    const { user } = renderInApp(<SystemHealthConsole Icon={Icon} />, signedIn)

    expect(await screen.findByText("Everything is working.")).toBeInTheDocument()
    expect(screen.getByText("Catalogue database")).toBeInTheDocument()
    expect(await screen.findByText(/Nothing is overdue/)).toBeInTheDocument()
    const day = await screen.findByRole("table", { name: "Last 24 hours" })
    expect(within(day).getByText("7")).toBeInTheDocument()
    await user.click(screen.getByRole("tab", { name: "Messages" }))
    const messages = await screen.findByRole("table", { name: "Messages" })
    expect(within(messages).getByText("SMTP: mailbox unavailable")).toBeInTheDocument()
    expect(within(messages).getByText("asha@example.com")).toBeInTheDocument()
    expect(calls[0]).toContain("state=Failed")
    expect(screen.queryByRole("button", { name: /^Retry/ })).not.toBeInTheDocument()
  })

  it("warns when messages are overdue and when a check is down", async () => {
    backend({ permissions: ["SuperAdmin.Notifications.View"], overdue: 3, health: "Unhealthy" })
    renderInApp(<SystemHealthConsole Icon={Icon} />, signedIn)

    expect(await screen.findByText(/3 messages are overdue/)).toHaveAttribute("role", "alert")
    expect(await screen.findByText(/Not working: check the red or amber items/)).toBeInTheDocument()
  })

  it("retries a failed message for someone who may edit", async () => {
    const calls = backend({ permissions: ["SuperAdmin.Notifications.View", "SuperAdmin.Notifications.Edit"] })
    const { user } = renderInApp(<SystemHealthConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("tab", { name: "Messages" }))
    await user.click(await screen.findByRole("button", { name: "Retry Email to asha@example.com" }))
    expect(await screen.findByText("Queued again. The worker will send it shortly.")).toBeInTheDocument()
    expect(calls).toContain("retry")
  })

  it("is closed to someone without the Notifications permission", async () => {
    backend({ permissions: ["SuperAdmin.Payments.View"] })
    renderInApp(<SystemHealthConsole Icon={Icon} />, signedIn)
    expect(await screen.findByText(/don't have access|not have access|restricted/i)).toBeInTheDocument()
  })

  it("shows business work and recent alerts on the status tab", async () => {
    backend({ permissions: ["SuperAdmin.Notifications.View"] })
    renderInApp(<SystemHealthConsole Icon={Icon} />, signedIn)
    expect(await screen.findByText("Orders awaiting the client")).toBeInTheDocument()
    expect(await screen.findByText("3 message(s) are waiting too long.")).toBeInTheDocument()
  })

  it("shows the worker, the setup checklist and sends a test email", async () => {
    const calls = backend({ permissions: ["SuperAdmin.Notifications.View", "SuperAdmin.Notifications.Edit"] })
    const { user } = renderInApp(<SystemHealthConsole Icon={Icon} />, signedIn)

    await user.click(await screen.findByRole("tab", { name: "Background jobs" }))
    expect(await screen.findByText(/The worker is running/)).toBeInTheDocument()
    expect(screen.getByText("BackupVerificationJob")).toBeInTheDocument()

    await user.click(screen.getByRole("tab", { name: "Setup" }))
    expect(await screen.findByText("Emails are only written to the log, not sent.")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Send test email" }))
    expect(await screen.findByText("Queued. Check the admin contact mailbox.")).toBeInTheDocument()
    expect(calls).toContain("test-email")
  })

  it("keeps the activity, security and error tabs for platform staff only", async () => {
    backend({ permissions: ["SuperAdmin.Notifications.View"] })
    const first = renderInApp(<SystemHealthConsole Icon={Icon} />, signedIn)
    await screen.findByRole("tab", { name: "Setup" })
    expect(screen.queryByRole("tab", { name: "Activity log" })).not.toBeInTheDocument()
    first.unmount()

    backend({ permissions: platform })
    const { user } = renderInApp(<SystemHealthConsole Icon={Icon} />, signedIn)
    await user.click(await screen.findByRole("tab", { name: "Activity log" }))
    expect(await screen.findByText("Email, Phone")).toBeInTheDocument()
    expect(screen.getByText("Asha Patel")).toBeInTheDocument()
    expect(screen.getByText("Super Administrator")).toBeInTheDocument()
    await user.click(screen.getByRole("tab", { name: "Security" }))
    expect(await screen.findByText("Sign-in failed (bad_password) for user x.")).toBeInTheDocument()
    await user.click(screen.getByRole("tab", { name: "Browser errors" }))
    expect(await screen.findByText(/No browser errors reported/)).toBeInTheDocument()
  })
})
