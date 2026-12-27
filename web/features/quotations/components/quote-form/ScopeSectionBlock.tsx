"use client";

import { Plus, Trash2 } from "lucide-react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { Button } from "@/shared/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/shared/ui/form";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { makeScopeItem, type QuoteValues } from "./quote-form-helpers";

export function ScopeSectionBlock({
  sectionIndex,
  onRemove,
}: {
  sectionIndex: number;
  onRemove: () => void;
}) {
  const { control } = useFormContext<QuoteValues>();
  const {
    fields: itemFields,
    append: appendItem,
    remove: removeItem,
  } = useFieldArray({ control, name: `commonScope.sections.${sectionIndex}.items` });

  return (
    <div className="space-y-3 rounded-xl border border-border/80 bg-muted/10 p-4">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <FormField
            control={control}
            name={`commonScope.sections.${sectionIndex}.title`}
            render={({ field }) => (
              <FormItem>
                <FormLabel required>Section title</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    placeholder="Enter section title"
                    className="bg-background"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive shrink-0"
          aria-label={`Remove section ${sectionIndex + 1}`}
          onClick={onRemove}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>

      <div className="space-y-2">
        {itemFields.map((itemField, itemIndex) => (
          <div
            key={itemField.id}
            className="grid items-start gap-2.5 rounded-lg border border-border/70 bg-background p-3 sm:grid-cols-12"
          >
            <div className="sm:col-span-4">
              <FormField
                control={control}
                name={`commonScope.sections.${sectionIndex}.items.${itemIndex}.title`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="crm-type-caption text-muted-foreground" required>
                      Item title
                    </FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="Enter item title"
                        className="bg-background"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="sm:col-span-7">
              <FormField
                control={control}
                name={`commonScope.sections.${sectionIndex}.items.${itemIndex}.description`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="crm-type-caption text-muted-foreground">
                      Description
                    </FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        rows={2}
                        placeholder="Describe the scope item"
                        className="min-h-9 resize-y bg-background"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex items-end justify-end sm:col-span-1 sm:pt-5">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                disabled={itemFields.length === 1}
                aria-label={`Remove scope item ${itemIndex + 1}`}
                onClick={() => removeItem(itemIndex)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-full border-dashed text-muted-foreground hover:border-foreground/30 hover:bg-muted/40 hover:text-foreground"
        disabled={itemFields.length >= 50}
        onClick={() => appendItem(makeScopeItem())}
      >
        <Plus className="size-3.5" />
        Add item
      </Button>
    </div>
  );
}
