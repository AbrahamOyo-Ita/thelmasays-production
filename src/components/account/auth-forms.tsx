"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field, Input } from "@/components/ui/field";
import {
  accountForgotAction,
  accountNewPasswordAction,
  accountSignInAction,
  resendConfirmationAction,
  signUpAction,
  type AccountFormState,
} from "@/app/account/(auth)/actions";
import { fieldProps, FormError, FormNotice, PasswordInput, SubmitButton } from "@/components/admin/auth/bits";

const PASSWORD_HINT = "At least 10 characters. A short sentence works well.";
const link = "font-semibold text-burgundy-700 underline underline-offset-4 hover:text-burgundy-900";

export function AccountSignInForm({ next }: { next: string }) {
  const [state, action] = useActionState<AccountFormState, FormData>(accountSignInAction, null);
  const f = state?.fields ?? {};
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="next" value={next} />
      <FormError message={state?.error} />
      <Field id="email" label="Email" error={f.email}>
        <Input id="email" name="email" type="email" autoComplete="username" inputMode="email" required autoFocus {...fieldProps("email", f.email)} />
      </Field>
      <Field id="password" label="Password" error={f.password}>
        <PasswordInput id="password" name="password" autoComplete="current-password" required {...fieldProps("password", f.password)} />
      </Field>
      <SubmitButton>Sign in</SubmitButton>
      <div className="flex flex-wrap items-center justify-between gap-3 text-small">
        <Link href="/account/forgot" className={link}>Forgot your password?</Link>
        <Link href="/account/sign-up" className={link}>Create an account</Link>
      </div>
    </form>
  );
}

export function SignUpForm() {
  const [state, action] = useActionState<AccountFormState, FormData>(signUpAction, null);
  const f = state?.fields ?? {};
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormError message={state?.error} />
      <Field id="name" label="Your name" error={f.name}>
        <Input id="name" name="name" autoComplete="name" required autoFocus {...fieldProps("name", f.name)} />
      </Field>
      <Field id="email" label="Email" hint="Use the email you gave us before, so your past requests show up." error={f.email}>
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required {...(f.email ? fieldProps("email", f.email) : { "aria-describedby": "email-hint" })} />
      </Field>
      <Field id="password" label="Password" hint={PASSWORD_HINT} error={f.password}>
        <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={10} {...(f.password ? fieldProps("password", f.password) : { "aria-describedby": "password-hint" })} />
      </Field>
      <SubmitButton>Create my account</SubmitButton>
      <p className="text-center text-small text-grey-700">
        Already have one? <Link href="/account/sign-in" className={link}>Sign in</Link>
      </p>
    </form>
  );
}

export function ResendForm() {
  const [state, action] = useActionState<AccountFormState, FormData>(resendConfirmationAction, null);
  if (state?.message) return <FormNotice message={state.message} />;
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <FormError message={state?.error} />
      <Field id="email" label="Email" error={state?.fields?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required {...fieldProps("email", state?.fields?.email)} />
      </Field>
      <SubmitButton className="!bg-white !text-burgundy-700 shadow-[inset_0_0_0_1px_var(--color-burgundy-700)] hover:!bg-pink-50">Send a new link</SubmitButton>
    </form>
  );
}

export function AccountForgotForm() {
  const [state, action] = useActionState<AccountFormState, FormData>(accountForgotAction, null);
  if (state?.message) return <FormNotice message={state.message} />;
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormError message={state?.error} />
      <Field id="email" label="Email" error={state?.fields?.email}>
        <Input id="email" name="email" type="email" autoComplete="username" required autoFocus {...fieldProps("email", state?.fields?.email)} />
      </Field>
      <SubmitButton>Send me a reset link</SubmitButton>
      <Link href="/account/sign-in" className={`self-center text-small ${link}`}>Back to sign in</Link>
    </form>
  );
}

export function AccountNewPasswordForm() {
  const [state, action] = useActionState<AccountFormState, FormData>(accountNewPasswordAction, null);
  const f = state?.fields ?? {};
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      <FormError message={state?.error} />
      <Field id="password" label="New password" hint={PASSWORD_HINT} error={f.password}>
        <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={10} {...(f.password ? fieldProps("password", f.password) : { "aria-describedby": "password-hint" })} />
      </Field>
      <Field id="confirm" label="Type it again" error={f.confirm}>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required {...fieldProps("confirm", f.confirm)} />
      </Field>
      <SubmitButton>Save my new password</SubmitButton>
    </form>
  );
}
