"use client";

import { Lock } from "lucide-react";
import { useFormContext } from "react-hook-form";
import { FieldIcon } from "@/shared/components/form-fields";
import { DateInput } from "@/shared/ui/date-picker";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Textarea } from "@/shared/ui/textarea";
import { NONE_VALUE, type ProjectFormValues } from "./project-form-schema";

function FormSectionHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="space-y-0.5 pb-1">
      <h2 className="text-sm font-semibold text-foreground tracking-tight">
        {title}
      </h2>
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </div>
  );
}

export function ProjectCreateSections({
  deals,
  companies,
  customers,
  employees,
  canEditFinancials,
  isClosed,
  onDealSelect,
}: {
  deals: Array<{ id: string; name?: string; title?: string }>;
  companies: Array<{ id: string; name: string }>;
  customers: Array<{ id: string; name: string }>;
  employees: Array<{ id: string; name?: string | null; email?: string | null }>;
  canEditFinancials: boolean;
  isClosed: boolean;
  onDealSelect: (dealId: string) => void;
}) {
  const form = useFormContext<ProjectFormValues>();

  return (
    <>
      {/* Section 1: Project Identity */}
      <section className="space-y-4">
        <FormSectionHeader
          title="Project Identity"
          description="Link a CRM deal to auto-fill client and contract details."
        />

        <div className="grid grid-cols-1 gap-4">
          <FormField
            control={form.control}
            name="dealId"
            render={({ field }) => (
              <FormItem>
                <FormLabel required>Linked Deal</FormLabel>
                <Select value={field.value || ""} onValueChange={onDealSelect}>
                  <div className="relative flex items-center w-full group">
                    <FieldIcon iconName="deals" />
                    <FormControl>
                      <SelectTrigger className="w-full pl-9">
                        <SelectValue placeholder="Select a deal" />
                      </SelectTrigger>
                    </FormControl>
                  </div>
                  <SelectContent>
                    {deals.map((deal) => (
                      <SelectItem key={deal.id} value={deal.id}>
                        {deal.name || deal.title || deal.id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormDescription>
                  Selecting a deal will automatically populate project name, company, contact, and contract value if available.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel required>Project Name</FormLabel>
                <div className="relative flex items-center w-full group">
                  <FieldIcon iconName="modules" />
                  <FormControl>
                    <Input placeholder="Enter project name" className="pl-9" {...field} />
                  </FormControl>
                </div>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </section>

      {/* Section 2: Client & Ownership */}
      <section className="space-y-4 border-t border-border/70 pt-6">
        <FormSectionHeader
          title="Client & Ownership"
          description="Associate the client organization, primary contact, and internal owner."
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <FormField
            control={form.control}
            name="companyId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Company</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <div className="relative flex items-center w-full group">
                    <FieldIcon iconName="companies" />
                    <FormControl>
                      <SelectTrigger className="w-full pl-9">
                        <SelectValue placeholder="None" />
                      </SelectTrigger>
                    </FormControl>
                  </div>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE}>None</SelectItem>
                    {companies.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="customerId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Contact / Customer</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <div className="relative flex items-center w-full group">
                    <FieldIcon iconName="user" />
                    <FormControl>
                      <SelectTrigger className="w-full pl-9">
                        <SelectValue placeholder="None" />
                      </SelectTrigger>
                    </FormControl>
                  </div>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE}>None</SelectItem>
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="ownerId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Project Owner</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <div className="relative flex items-center w-full group">
                    <FieldIcon iconName="employees" />
                    <FormControl>
                      <SelectTrigger className="w-full pl-9">
                        <SelectValue placeholder="Assign owner" />
                      </SelectTrigger>
                    </FormControl>
                  </div>
                  <SelectContent>
                    <SelectItem value={NONE_VALUE}>Unassigned</SelectItem>
                    {employees.map((emp) => (
                      <SelectItem key={emp.id} value={emp.id}>
                        {emp.name || emp.email || emp.id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </section>

      {/* Section 3: Timeline */}
      <section className="space-y-4 border-t border-border/70 pt-6">
        <FormSectionHeader
          title="Delivery Timeline"
          description="Set the planned kickoff date."
        />

        <div>
          <FormField
            control={form.control}
            name="startDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Start Date</FormLabel>
                <FormControl>
                  <DateInput {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </section>

      {/* Section 4: Contract & GST Terms */}
      {canEditFinancials && (
        <section className="space-y-4 border-t border-border/70 pt-6">
          <FormSectionHeader
            title="Contract & GST Terms"
            description="Define contract value and GST treatment for accurate billing and balance tracking."
          />

          {isClosed && (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <Lock className="size-3.5 shrink-0" />
              <span>
                Contract value and GST basis are locked because this project is closed. Reopen the project to edit financial terms.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="contractValue"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contract Value (INR)</FormLabel>
                  <div className="relative flex items-center w-full group">
                    <FieldIcon iconName="currency" />
                    <FormControl>
                      <Input
                        type="text"
                        inputMode="decimal"
                        placeholder="Enter contract value"
                        disabled={isClosed}
                        className="pl-9"
                        {...field}
                      />
                    </FormControl>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="taxBasis"
              render={({ field }) => (
                <FormItem>
                  <FormLabel required>GST Basis</FormLabel>
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={isClosed}
                  >
                    <div className="relative flex items-center w-full group">
                      <FieldIcon iconName="invoices" />
                      <FormControl>
                        <SelectTrigger className="w-full pl-9">
                          <SelectValue placeholder="Select GST basis" />
                        </SelectTrigger>
                      </FormControl>
                    </div>
                    <SelectContent>
                      <SelectItem value="EXCLUSIVE_OF_TAX">
                        Exclusive of GST (GST billed on top)
                      </SelectItem>
                      <SelectItem value="INCLUSIVE_OF_TAX">
                        Inclusive of GST (GST included in contract)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </section>
      )}

      {/* Section 5: Scope & Description */}
      <section className="space-y-4 border-t border-border/70 pt-6">
        <FormSectionHeader
          title="Scope & Notes"
          description="Summarize deliverables, key assumptions, or handoff context."
        />

        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description</FormLabel>
              <div className="relative flex w-full group">
                <FieldIcon iconName="alignLeft" align="top" />
                <FormControl>
                  <Textarea
                    rows={4}
                    placeholder="Scope summary, deliverables, or handoff notes"
                    className="pl-9"
                    {...field}
                  />
                </FormControl>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
      </section>
    </>
  );
}
