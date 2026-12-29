import { Elysia } from "elysia";
import { completeLoginRoute } from "./complete-login.route";
import { completeSignupRoute } from "./complete-signup.route";
import { doUserVerificationRoute } from "./do-user-verification.route";
import { loginRoute } from "./login.route";
import { logoutRoute } from "./logout.route";
import { newPasswordRoute } from "./new-password.route";
import { passwordResetRoute } from "./password-reset.route";
import { resendUserVerificationCodeRoute } from "./resend-user-verification-code.route";
import { signupRoute } from "./signup.route";

const authenticationRoutes = new Elysia()
	.use(signupRoute)
	.use(completeSignupRoute)
	.use(loginRoute)
	.use(completeLoginRoute)
	.use(doUserVerificationRoute)
	.use(resendUserVerificationCodeRoute)
	.use(passwordResetRoute)
	.use(newPasswordRoute)
	.use(logoutRoute);

export { authenticationRoutes };
