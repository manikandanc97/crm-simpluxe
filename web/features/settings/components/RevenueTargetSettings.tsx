"use client";

import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import { CRM_ROLES } from "@/shared/lib/auth/rbac/roles";
import { useAuth } from "@/features/auth/components/auth-provider";
import { EmptyState } from "@/shared/components/EmptyState";
import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchRevenueTargets } from "@/shared/lib/api/crm";
import { Card, CardDescription, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { DateInput } from "@/shared/ui/date-picker";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/ui/select";
import { toast } from "sonner";
import { Target, Plus, Copy, Check, Trash2, Pencil, Calendar, Info, Loader2 } from "lucide-react";
import { AppIcon } from "@/shared/components/icons/icon-registry";
import client from "@/shared/lib/api/client";
import { useCurrency } from "@/shared/hooks/use-currency";
import { useDirtyState } from "@/shared/hooks/use-dirty-form";
import { UnsavedWarning } from "@/shared/components/unsaved-warning";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/shared/ui/dialog";
import { CRMActionMenu } from "@/shared/components/crm/CRMActionMenu";
import { CRMDeleteDialog } from "@/shared/components/crm/CRMDeleteDialog";
import { Badge } from "@/shared/ui/badge";
import { Progress } from "@/shared/ui/progress";
import { ScrollArea } from "@/shared/ui/scroll-area";
import { Label } from "@/shared/ui/label";
import { Skeleton } from "@/shared/ui/skeleton";

interface RevenueTargetSettingsProps {
  embedded?: boolean;
}

export default function RevenueTargetSettings({ embedded = false }: RevenueTargetSettingsProps) {
  const { user } = useAuth();
  const canCreateTarget = user?.role === CRM_ROLES.ADMIN || user?.isOrgOwner || user?.isSuperAdmin;
  const queryClient = useQueryClient();
  const { formatCurrency, currencyCode } = useCurrency();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [showWarning, setShowWarning] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const defaultFormState = {
    name: "",
    periodType: "MONTHLY",
    value: "",
    currency: currencyCode,
    startDate: new Date().toISOString().split("T")[0],
    endDate: new Date(new Date().setMonth(new Date().getMonth() + 1)).toISOString().split("T")[0],
  };

  const [formData, setFormData] = useState(defaultFormState);
  const [originalFormData, setOriginalFormData] = useState(defaultFormState);

  React.useEffect(() => {
    (() => setFormData(prev => ({ ...prev, currency: currencyCode })))();
    (() => setOriginalFormData(prev => ({ ...prev, currency: currencyCode })))();
  }, [currencyCode]);

  const { isDirty } = useDirtyState(formData, originalFormData);

  const { data: targets, isLoading, isLoadingError, refetch } = useQuery({
    queryKey: ["revenue-targets"],
    queryFn: fetchRevenueTargets,
    staleTime: 5 * 60 * 1000,
  });

  const createTarget = useMutation({
    mutationFn: async (data: ReturnType<typeof JSON.parse>) => {
      const res = await client.post("/crm/settings/revenue-targets", data);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["revenue-targets"] });
      queryClient.invalidateQueries({ queryKey: ["revenue-target"] });
      queryClient.invalidateQueries({ queryKey: ["dashboardData"] });
      queryClient.invalidateQueries({ queryKey: ["reports"] });
      toast.success("Revenue target created successfully");
      closeForm();
    },
    onError: () => toast.error("Failed to create revenue target"),
  });

  const updateTarget = useMutation({
    mutationFn: async (data: ReturnType<typeof JSON.parse>) => {
      const { id, ...rest } = data;
      const res = await client.put(`/crm/settings/revenue-targets/${id}`, rest);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["revenue-targets"] });
      queryClient.invalidateQueries({ queryKey: ["revenue-target"] });
      queryClient.invalidateQueries({ queryKey: ["dashboardData"] });
      queryClient.invalidateQueries({ queryKey: ["reports"] });
      toast.success("Revenue target updated successfully");
      closeForm();
    },
    onError: () => toast.error("Failed to update revenue target"),
  });

  const deleteTarget = useMutation({
    mutationFn: async (id: string) => {
      const res = await client.delete(`/crm/settings/revenue-targets/${id}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["revenue-targets"] });
      queryClient.invalidateQueries({ queryKey: ["revenue-target"] });
      queryClient.invalidateQueries({ queryKey: ["dashboardData"] });
      queryClient.invalidateQueries({ queryKey: ["reports"] });
      toast.success("Revenue target deleted successfully");
      setDeleteId(null);
    },
    onError: () => toast.error("Failed to delete revenue target"),
  });

  const handleEdit = (target: ReturnType<typeof JSON.parse>) => {
    const editState = {
      name: target.name || `${target.periodType} TARGET`,
      periodType: target.periodType,
      value: target.value.toString(),
      currency: target.currency,
      startDate: new Date(target.startDate).toISOString().split("T")[0],
      endDate: new Date(target.endDate).toISOString().split("T")[0],
    };
    setFormData(editState);
    setOriginalFormData(editState);
    setEditingId(target.id);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setTimeout(() => {
      setEditingId(null);
      setFormData({ ...defaultFormState, currency: currencyCode });
      setOriginalFormData({ ...defaultFormState, currency: currencyCode });
    }, 300); // Wait for drawer animation
  };

  const handleOpenChange = (open: boolean) => {
    if (!open && isDirty) {
      setShowWarning(true);
      return;
    }
    if (!open) {
      closeForm();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...formData,
      value: Number(formData.value),
    };
    if (editingId) {
      updateTarget.mutate({ id: editingId, ...payload });
    } else {
      createTarget.mutate(payload);
    }
  };


  const getStatusBadge = (target: ReturnType<typeof JSON.parse>) => {
    const now = new Date();
    const startDate = new Date(target.startDate);
    const endDate = new Date(target.endDate);
    
    if (target.isActive === false) return <Badge variant="neutral">Draft</Badge>;
    if (now < startDate) return <Badge variant="info">Upcoming</Badge>;
    if (now > endDate) return <Badge variant="destructive">Expired</Badge>;
    return <Badge variant="success">Active</Badge>;
  };

  const openCreate = () => {
    setEditingId(null);
    setFormData({ ...defaultFormState, currency: currencyCode });
    setOriginalFormData({ ...defaultFormState, currency: currencyCode });
    setIsFormOpen(true);
  };

  const Container = embedded ? "div" : Card;

  return (
    <Container className={embedded ? "flex flex-col" : undefined}>
      {embedded ? (
        <div className="flex items-start sm:items-center justify-between gap-4 px-6 py-5 pr-12 border-b border-border bg-card/50">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground tracking-tight">
              Revenue Target Settings
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Configure organizational and team revenue goals.
            </p>
          </div>
          {canCreateTarget && Boolean(targets?.length) && (
            <Button
              size="sm"
              className="rounded-lg h-9 px-3.5 text-xs font-semibold gap-1.5 shadow-xs shrink-0 cursor-pointer"
              onClick={openCreate}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Target</span>
            </Button>
          )}
        </div>
      ) : (
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-2xl">Revenue Targets</CardTitle>
              <CardDescription className="text-sm mt-1">Configure organizational and team revenue goals.</CardDescription>
            </div>
            {canCreateTarget && Boolean(targets?.length) && (
              <Button className="rounded-lg h-9 px-4 text-xs font-semibold gap-1.5 shadow-xs cursor-pointer" onClick={openCreate}>
                <Plus className="w-3.5 h-3.5" />
                <span>New Target</span>
              </Button>
            )}
          </div>
        </CardHeader>
      )}
      <div className={embedded ? "p-6" : "p-6 pt-0"}>
        {isLoading ? (
          <div className="space-y-6">
            <div className="p-6 border shadow-sm rounded-2xl bg-card space-y-5">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <Skeleton className="w-12 h-12 rounded-2xl shrink-0" />
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-5 w-40" />
                      <Skeleton className="h-5 w-16 rounded-full" />
                    </div>
                    <Skeleton className="h-3 w-48" />
                  </div>
                </div>
                <div className="flex items-center gap-6">
                  <div className="space-y-1">
                    <Skeleton className="h-2.5 w-20" />
                    <Skeleton className="h-6 w-24" />
                  </div>
                  <div className="h-8 w-px bg-border" />
                  <div className="space-y-1">
                    <Skeleton className="h-2.5 w-16" />
                    <Skeleton className="h-6 w-24" />
                  </div>
                </div>
              </div>
              <div className="space-y-2 pt-2">
                <div className="flex justify-between">
                  <Skeleton className="h-3 w-28" />
                  <Skeleton className="h-3 w-12" />
                </div>
                <Skeleton className="h-3 w-full rounded-full" />
              </div>
            </div>

            <div className="space-y-3">
              <Skeleton className="h-4 w-36" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border bg-card space-y-3">
                  <div className="flex justify-between">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-4 w-12 rounded-full" />
                  </div>
                  <Skeleton className="h-2 w-full rounded-full" />
                </div>
                <div className="p-4 rounded-xl border bg-card space-y-3">
                  <div className="flex justify-between">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-4 w-12 rounded-full" />
                  </div>
                  <Skeleton className="h-2 w-full rounded-full" />
                </div>
              </div>
            </div>
          </div>
        ) : isLoadingError ? (
          <PageErrorState title="Could not load revenue targets" onRetry={() => void refetch()} />
        ) : targets?.length === 0 ? (
          <EmptyState
            icon={Target}
            title="No revenue targets yet"
            primaryAction={canCreateTarget ? { label: "Create target", onClick: openCreate, icon: Plus } : undefined}
          />
        ) : (
          <div className="space-y-6">
            {/* Active Target */}
            {(() => {
              const activeTarget = targets?.find((t: ReturnType<typeof JSON.parse>) => t.isActive);
              if (!activeTarget) return null;
              
              const currentRev = activeTarget.currentRevenue || 0;
              const targetVal = activeTarget.value || 0;
              const progress = targetVal > 0 ? Math.min(100, Math.round((currentRev / targetVal) * 100)) : 0;
              const remainingVal = Math.max(0, targetVal - currentRev);
              
              return (
                <div
                  key={activeTarget.id}
                  className="group flex flex-col gap-5 p-5 border border-border rounded-xl bg-card transition-colors hover:border-primary/30 shadow-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                        <Target className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="font-semibold text-sm sm:text-base text-foreground tracking-tight truncate">
                            {activeTarget.name || `${activeTarget.periodType} Target`}
                          </h4>
                          {getStatusBadge(activeTarget)}
                        </div>
                        <div className="flex items-center gap-2.5 text-xs text-muted-foreground mt-1 flex-wrap">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 shrink-0" />
                            {activeTarget.periodType === "MONTHLY"
                              ? "Auto-renews every month"
                              : `${new Date(activeTarget.startDate).toLocaleDateString()} - ${new Date(activeTarget.endDate).toLocaleDateString()}`}
                          </span>
                          <span className="text-border">•</span>
                          <span className="inline-flex items-center gap-1 text-primary font-medium">
                            {activeTarget.goalType || "Revenue"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0">
                      <div className="flex items-center gap-5">
                        <div className="text-left sm:text-right">
                          <p className="text-[11px] font-medium text-muted-foreground">Current</p>
                          <p className="text-base sm:text-lg font-bold tracking-tight text-foreground tabular-nums">
                            {formatCurrency(currentRev)}
                          </p>
                        </div>
                        <div className="h-8 w-px bg-border" />
                        <div className="text-left">
                          <p className="text-[11px] font-medium text-muted-foreground">Target</p>
                          <p className="text-base sm:text-lg font-bold tracking-tight text-muted-foreground tabular-nums">
                            {formatCurrency(targetVal)}
                          </p>
                        </div>
                      </div>

                      <CRMActionMenu
                        items={[
                          {
                            label: "Set as Inactive",
                            icon: Check,
                            onClick: () => updateTarget.mutate({ id: activeTarget.id, isActive: false }),
                          },
                          {
                            label: "Edit Target",
                            icon: Pencil,
                            onClick: () => handleEdit(activeTarget),
                          },
                          {
                            label: "Duplicate Target",
                            icon: Copy,
                            onClick: () => {
                              handleEdit(activeTarget);
                              setEditingId(null);
                            },
                          },
                          {
                            label: "Delete",
                            icon: Trash2,
                            variant: "destructive" as const,
                            separatorBefore: true,
                            onClick: () => setDeleteId(activeTarget.id),
                          },
                        ]}
                      />
                    </div>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-border/60">
                    <Progress value={progress} className="h-2 bg-muted" indicatorClassName="bg-primary" />
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground tabular-nums">
                        {progress}% achieved
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        Remaining: {formatCurrency(remainingVal)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Inactive Targets Grid */}
            {(() => {
              const inactiveTargets = targets?.filter((t: ReturnType<typeof JSON.parse>) => !t.isActive) || [];
              if (inactiveTargets.length === 0) return null;

              return (
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Previous Targets
                  </h3>
                  <div className={embedded ? "grid grid-cols-1 sm:grid-cols-2 gap-3" : "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"}>
                    {inactiveTargets.map((target: ReturnType<typeof JSON.parse>) => (
                      <div
                        key={target.id}
                        className="group flex flex-col p-4 border border-border rounded-xl bg-card transition-colors hover:border-primary/30"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-muted text-muted-foreground border border-border/60 flex items-center justify-center shrink-0">
                              <Target className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <h4 className="font-semibold text-sm text-foreground tracking-tight truncate">
                                {target.name || `${target.periodType} Target`}
                              </h4>
                              <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                                <Calendar className="w-3 h-3 shrink-0" />
                                {new Date(target.startDate).toLocaleDateString()}
                              </div>
                            </div>
                          </div>

                          <CRMActionMenu
                            items={[
                              {
                                label: "Set as Active",
                                icon: Check,
                                className: "text-primary font-medium",
                                onClick: () => updateTarget.mutate({ id: target.id, isActive: true }),
                              },
                              {
                                label: "Edit Target",
                                icon: Pencil,
                                onClick: () => handleEdit(target),
                              },
                              {
                                label: "Duplicate Target",
                                icon: Copy,
                                onClick: () => {
                                  handleEdit(target);
                                  setEditingId(null);
                                },
                              },
                              {
                                label: "Delete",
                                icon: Trash2,
                                variant: "destructive" as const,
                                separatorBefore: true,
                                onClick: () => setDeleteId(target.id),
                              },
                            ]}
                          />
                        </div>

                        <div className="mt-4 pt-3 border-t border-border/60 flex items-center justify-between">
                          <span className="text-xs text-muted-foreground">Target</span>
                          <span className="text-sm font-semibold text-foreground tabular-nums">
                            {formatCurrency(target.value || 0)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      <Dialog open={isFormOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="w-full sm:max-w-2xl p-0 flex flex-col bg-background max-h-[90vh] overflow-hidden gap-0">
          <DialogHeader className="p-6 border-b shrink-0">
            <DialogTitle className="text-xl">{editingId ? "Edit Revenue Target" : "Create New Target"}</DialogTitle>
            <DialogDescription>
              Configure specific revenue goals, assignment, and calculation rules.
            </DialogDescription>
          </DialogHeader>
          
          <ScrollArea className="flex-1 p-6">
            <form id="target-form" onSubmit={handleSubmit} className="space-y-8 pb-6">
              
              {/* General Section */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b">
                  <Info className="w-4 h-4 text-primary" />
                  <h3 className="font-semibold text-sm">General</h3>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Target Name</Label>
                    <Input 
                      value={formData.name} 
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })} 
                      placeholder="Enter sales target name" 
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Period Type</Label>
                    <Select value={formData.periodType} onValueChange={(val) => setFormData({ ...formData, periodType: val })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MONTHLY">Monthly</SelectItem>
                        <SelectItem value="QUARTERLY">Quarterly</SelectItem>
                        <SelectItem value="YEARLY">Yearly</SelectItem>
                        <SelectItem value="CUSTOM">Custom</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Target Section */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b">
                  <Target className="w-4 h-4 text-primary" />
                  <h3 className="font-semibold text-sm">Target Value</h3>
                </div>
                <div className="space-y-2">
                  <Label>Revenue Amount</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm font-medium">
                      {currencyCode}
                    </span>
                    <Input 
                      type="number" 
                      required 
                      className="pl-12"
                      value={formData.value} 
                      onChange={(e) => setFormData({ ...formData, value: e.target.value })} 
                      placeholder="Enter target amount" 
                    />
                  </div>
                  <p className="crm-type-caption text-muted-foreground mt-1">Currency is inherited from global settings.</p>
                </div>
              </div>

              {/* Duration Section */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b">
                  <Calendar className="w-4 h-4 text-primary" />
                  <h3 className="font-semibold text-sm">Duration</h3>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="target-start-date">Start Date</Label>
                    <DateInput
                      id="target-start-date"
                      required
                      value={formData.startDate}
                      onChange={(date) => setFormData({ ...formData, startDate: date })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="target-end-date">End Date</Label>
                    <DateInput
                      id="target-end-date"
                      required
                      value={formData.endDate}
                      onChange={(date) => setFormData({ ...formData, endDate: date })}
                    />
                  </div>
                </div>
              </div>









            </form>
          </ScrollArea>
          
          <DialogFooter className="m-0 p-6 bg-background border-t shrink-0">
            <div className="flex gap-3 w-full justify-end">
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} className="cursor-pointer">
                <AppIcon name="close" size={14} className="mr-1.5" />
                Cancel
              </Button>
              <Button type="submit" form="target-form" disabled={!isDirty || createTarget.isPending || updateTarget.isPending} className="px-8">
                {createTarget.isPending || updateTarget.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                {createTarget.isPending || updateTarget.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <UnsavedWarning 
        open={showWarning} 
        onOpenChange={setShowWarning} 
        onConfirm={() => { setShowWarning(false); closeForm(); }} 
        onCancel={() => setShowWarning(false)} 
      />

      <CRMDeleteDialog
        isOpen={!!deleteId}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Delete Revenue Target?"
        itemName="Revenue Target"
        description="This action cannot be undone. This will permanently delete the revenue target and remove it from all dashboards."
        confirmLabel="Delete Target"
        isDeleting={deleteTarget.isPending}
        onConfirm={() => {
          if (deleteId) deleteTarget.mutate(deleteId);
        }}
      />

    </Container>
  );
}
