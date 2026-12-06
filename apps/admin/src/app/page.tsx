import { HomeRedirect } from "@/features/launch/home-redirect";
import { LAUNCH_REDIRECT_SCRIPT } from "@/lib/launch-state";

/**
 * Start URL of the installed app. A returning user is sent to their workspace by a tiny inline
 * script before any JavaScript bundle loads; everyone else sees the launch screen while the
 * session is checked.
 */
export default function HomePage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: LAUNCH_REDIRECT_SCRIPT }} />
      <HomeRedirect />
    </>
  );
}
