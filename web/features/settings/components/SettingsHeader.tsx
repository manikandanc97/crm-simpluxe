import React, { memo } from "react";
import { CRMPageHeader } from "@/shared/components/crm/CRMPageHeader";
import { getSettingsItemMetadata } from "../constants/settings-nav-config";

interface SettingsHeaderProps {
  activeSection: string;
}

const SettingsHeader = memo(({ activeSection }: SettingsHeaderProps) => {
  const { item } = getSettingsItemMetadata(activeSection);
  const Icon = item.icon;

  return (
    <CRMPageHeader
      title={item.label}
      subtitle={item.description}
      icon={Icon}
    />
  );
});

SettingsHeader.displayName = "SettingsHeader";

export default SettingsHeader;
