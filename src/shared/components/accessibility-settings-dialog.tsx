'use client';

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useAccessibility, type ColorblindMode } from '@/shared/providers/accessibility-provider';

interface AccessibilitySettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Shared dialog for all accessibility-related preferences. Used by both the
 * collapsed and expanded sidebar variants of the account dropdown so the
 * options stay in lock-step.
 */
export function AccessibilitySettingsDialog({ open, onOpenChange }: AccessibilitySettingsDialogProps) {
  const { colorblindMode, setColorblindMode, borderless, setBorderless } = useAccessibility();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Accessibility Settings</DialogTitle>
          <DialogDescription>
            Configure features to improve your Spotlight Local experience.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 space-y-6">
          <div className="space-y-2">
            <h4 className="text-sm font-medium leading-none">Colorblind Mode</h4>
            <p className="text-xs text-muted-foreground">Adjust colors to help distinguish elements.</p>
            <Select value={colorblindMode} onValueChange={(v) => setColorblindMode(v as ColorblindMode)}>
              <SelectTrigger>
                <SelectValue placeholder="Select mode" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None / Default</SelectItem>
                <SelectItem value="protanopia">Protanopia (Red-Blind)</SelectItem>
                <SelectItem value="deuteranopia">Deuteranopia (Green-Blind)</SelectItem>
                <SelectItem value="tritanopia">Tritanopia (Blue-Blind)</SelectItem>
                <SelectItem value="achromatopsia">Achromatopsia (Grayscale)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <Label htmlFor="borderless-toggle" className="text-sm font-medium leading-none">
                Borderless Mode
              </Label>
              <p className="text-xs text-muted-foreground">
                Hide all borders and distinguish components with soft shadows and pastel gradients, like 3D paper cutouts.
              </p>
            </div>
            <Switch
              id="borderless-toggle"
              checked={borderless}
              onCheckedChange={setBorderless}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

