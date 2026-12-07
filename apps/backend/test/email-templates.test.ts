import { describe, expect, it } from "vitest";
import { accountWelcomeEmail, passwordResetEmail } from "../src/modules/email/templates.js";

describe("email templates", () => {
  it("brands the email, escapes academy text and loads the icon from the link's site", () => {
    const email = accountWelcomeEmail({
      email: "coach@example.com",
      displayName: "Asha",
      academyName: "<b>Fit</b> & Co",
      role: "coach",
      signInUrl: "https://sportdesk.example/login",
    });
    expect(email.subject).toBe("Welcome to <b>Fit</b> & Co on Sport Desk");
    expect(email.html).toContain('src="https://sportdesk.example/icons/icon-192.png"');
    expect(email.html).toContain("Sent by Sport Desk for &lt;b&gt;Fit&lt;/b&gt; &amp; Co.");
    expect(email.html).not.toContain("<b>Fit</b>");
    expect(email.text).toContain("Sign in: https://sportdesk.example/login");
    expect(email.text).toContain("Steps: https://sportdesk.example/install");
  });

  it("still sends without the icon when the link isn't a full URL", () => {
    const email = passwordResetEmail({ email: "a@example.com", resetUrl: "/reset?token=x" });
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("Sport Desk");
  });
});
