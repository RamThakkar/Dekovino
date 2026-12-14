import { describe, expect, it, fireEvent, http, HttpResponse, screen, setupMockServer } from "@dekovino/testing"
import { renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import { DesignerSignIn } from "./sign-in"

const server = setupMockServer()

describe("Designer sign-in (approved design)", () => {
  it("signs in through the API and says when the password is wrong", async () => {
    let sent: unknown
    server.use(http.post(`${api}/api/auth/login`, async ({ request }) => {
      sent = await request.json()
      return HttpResponse.json({ title: "Unauthorized", status: 401 }, { status: 401 })
    }))
    const { user } = renderInApp(<DesignerSignIn />)
    expect(screen.getByRole("heading", { name: "Sign in to your desk" })).toBeInTheDocument()
    await user.type(screen.getByLabelText("Work email"), "meera.design@sample.dekovino.local")
    await user.type(screen.getByLabelText("Password", { exact: true }), "Wrong-Password-1")
    await user.click(screen.getByRole("button", { name: "Open designer workspace" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("The email or password is incorrect.")
    expect(sent).toMatchObject({ email: "meera.design@sample.dekovino.local" })
  })

  it("keeps the message when the browser re-fills the same saved sign-in, and clears it when something is retyped", async () => {
    server.use(http.post(`${api}/api/auth/login`, () => HttpResponse.json({ title: "Unauthorized", status: 401 }, { status: 401 })))
    const { user } = renderInApp(<DesignerSignIn />)
    await user.type(screen.getByLabelText("Work email"), "meera.design@sample.dekovino.local")
    await user.type(screen.getByLabelText("Password", { exact: true }), "Wrong-Password-1")
    await user.click(screen.getByRole("button", { name: "Open designer workspace" }))
    expect(await screen.findByRole("alert")).toBeInTheDocument()

    // Autofill fires an input event with the very same values: not a change.
    fireEvent.input(screen.getByLabelText("Work email"))
    fireEvent.input(screen.getByLabelText("Password", { exact: true }))
    expect(screen.getByRole("alert")).toBeInTheDocument()

    await user.type(screen.getByLabelText("Password", { exact: true }), "2")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})
