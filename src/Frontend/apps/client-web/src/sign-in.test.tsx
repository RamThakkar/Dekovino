import { describe, expect, it, http, HttpResponse, screen, setupMockServer } from "@dekovino/testing"
import { renderInApp, testApiBaseUrl as api } from "@dekovino/app-shell/testing"
import { ThemeProvider } from "@dekovino/app-shell"
import { ClientSignIn } from "./sign-in"

const server = setupMockServer()

describe("Client sign-in (approved design)", () => {
  it("signs in through the API, says when the password is wrong, and explains a forgotten password", async () => {
    let sent: unknown
    server.use(http.post(`${api}/api/auth/login`, async ({ request }) => {
      sent = await request.json()
      return HttpResponse.json({ title: "Unauthorized", status: 401 }, { status: 401 })
    }))
    const { user } = renderInApp(<ThemeProvider storageKey="dk-client-theme-test" defaultTheme="light"><ClientSignIn /></ThemeProvider>)
    expect(screen.getByRole("heading", { name: "Sign in to the Client workspace" })).toBeInTheDocument()
    await user.type(screen.getByLabelText("Company email"), "alpha.admin@sample.dekovino.local")
    await user.type(screen.getByLabelText("Password", { exact: true }), "Wrong-Password-1")
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("The email or password is incorrect.")
    expect(sent).toMatchObject({ email: "alpha.admin@sample.dekovino.local", password: "Wrong-Password-1" })

    await user.click(screen.getByRole("button", { name: "Forgot password?" }))
    expect(screen.getByText(/Ask your Dekovino administrator/)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /Back to sign in/ }))
    expect(screen.getByLabelText("Company email")).toBeInTheDocument()
  })
})
