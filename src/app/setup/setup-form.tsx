"use client";
import { setupAction } from "@/server/actions/auth";
import { useAction } from "@/components/action-form";
import { Button, Card, Field } from "@/components/ui";
import { TIMEZONES } from "@/lib/utils";

export function SetupForm({ needsToken }: { needsToken: boolean }) {
  const { state, formAction, pending, errors } = useAction(setupAction);
  return (
    <Card className="p-6">
      <form action={formAction} className="space-y-4">
        <Field label="Agency / Practice Name" error={errors?.agencyName} required>
          <input name="agencyName" required className="input" placeholder="e.g. Pacific Migration Partners" />
        </Field>
        <Field label="Administrator Full Name" error={errors?.name} required>
          <input name="name" required className="input" placeholder="Jane Smith" />
        </Field>
        <Field label="Administrator Email" error={errors?.email} required>
          <input name="email" type="email" required className="input" placeholder="admin@agency.com.au" />
        </Field>
        <Field label="Password" error={errors?.password} hint="Minimum 12 characters with upper, lower, and a number." required>
          <input name="password" type="password" required minLength={12} className="input" />
        </Field>
        <Field label="Primary Timezone" error={errors?.timezone} required>
          <select name="timezone" defaultValue="Australia/Sydney" className="input">
            {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
          </select>
        </Field>
        {needsToken && (
          <Field label="Setup Token" error={errors?.setupToken} required>
            <input name="setupToken" required className="input font-mono" />
          </Field>
        )}
        {state && !state.ok && <p className="text-[13px] text-danger">{state.error}</p>}
        <Button type="submit" loading={pending} className="w-full">Create Agency & Administrator</Button>
      </form>
    </Card>
  );
}
