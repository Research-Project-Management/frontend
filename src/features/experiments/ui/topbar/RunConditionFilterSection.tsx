'use client';

import React, { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { cn } from '@/shared/lib/utils';
import {
  CONDITION_OPERATORS,
  type ConditionOperator,
  type ConditionScope,
  formatConditionOperator,
  parseVisualConditionRules,
  serializeVisualConditionRules,
} from '../../core/view-models/run.vm';

interface RunConditionFilterSectionProps {
  filterExpr: string;
  onFilterExprChange: (next: string) => void;
  availableMetricKeys: string[];
  availableParamKeys: string[];
}

export function RunConditionFilterSection({
  filterExpr,
  onFilterExprChange,
  availableMetricKeys,
  availableParamKeys,
}: RunConditionFilterSectionProps) {
  const rules = useMemo(() => parseVisualConditionRules(filterExpr), [filterExpr]);
  const defaultFieldToken = availableMetricKeys[0]
    ? `metric:${availableMetricKeys[0]}`
    : availableParamKeys[0]
      ? `param:${availableParamKeys[0]}`
      : '';

  const [isAdding, setIsAdding] = useState(false);
  const [selectedField, setSelectedField] = useState<string>('');
  const [customScope, setCustomScope] = useState<ConditionScope>('metric');
  const [customKey, setCustomKey] = useState<string>('');
  const [op, setOp] = useState<ConditionOperator>('<');
  const [val, setVal] = useState<string>('');

  const hasDiscoveredFields =
    availableMetricKeys.length > 0 || availableParamKeys.length > 0;
  const activeFieldToken = selectedField || defaultFieldToken;

  const handleOpenAdd = () => {
    if (!selectedField && defaultFieldToken) {
      setSelectedField(defaultFieldToken);
    }
    setIsAdding((prev) => !prev);
  };

  const handleRemoveRule = (ruleId: string) => {
    const nextRules = rules.filter((r) => r.id !== ruleId);
    onFilterExprChange(serializeVisualConditionRules(nextRules));
  };

  const handleCommitRule = () => {
    const cleanVal = val.trim();
    if (!cleanVal) return;

    let scope: ConditionScope = customScope;
    let key = customKey.trim();

    if (hasDiscoveredFields && activeFieldToken) {
      if (activeFieldToken.startsWith('metric:')) {
        scope = 'metric';
        key = activeFieldToken.slice('metric:'.length);
      } else if (activeFieldToken.startsWith('param:')) {
        scope = 'param';
        key = activeFieldToken.slice('param:'.length);
      }
    }

    if (!key) return;

    const nextRules = [
      ...rules.filter((r) => !(r.scope === scope && r.key === key && r.op === op)),
      { scope, key, op, value: cleanVal },
    ];
    onFilterExprChange(serializeVisualConditionRules(nextRules));
    setVal('');
    setCustomKey('');
    setIsAdding(false);
  };

  const canCommit = hasDiscoveredFields
    ? Boolean(activeFieldToken && val.trim())
    : Boolean(customKey.trim() && val.trim());

  return (
    <div className="border-t border-border pt-2">
      <div className="flex w-full items-center justify-between px-1 py-0.5">
        <Button variant="ghost"
          type="button"
          onClick={handleOpenAdd}
          className="text-12 font-medium text-foreground cursor-pointer text-left h-auto px-0 py-0 has-[>svg]:px-0 gap-0 rounded-none whitespace-normal justify-start hover:bg-transparent"
        >
          Conditions
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={handleOpenAdd}
          aria-label={isAdding ? 'Close condition builder' : 'Add condition'}
          className={cn(
            'relative size-5 text-muted-foreground hover:text-foreground cursor-pointer before:absolute before:-inset-2 md:before:hidden',
            isAdding && 'bg-muted text-foreground',
          )}
        >
          {isAdding ? (
            <X className="size-3.5 shrink-0" strokeWidth={1.5} />
          ) : (
            <Plus className="size-3.5 shrink-0" strokeWidth={1.5} />
          )}
        </Button>
      </div>

      {rules.length > 0 && (
        <div className="space-y-1 pt-1.5 px-0.5">
          {rules.map((rule) => (
            <div
              key={rule.id}
              className="flex items-center justify-between gap-1.5 h-7 rounded-md border border-border bg-muted/35 px-2 text-11"
            >
              <div className="flex items-center gap-1.5 min-w-0 font-mono">
                <span className="text-10 font-sans text-muted-foreground shrink-0">
                  {rule.scope === 'metric' ? 'metric' : 'param'}
                </span>
                <span className="font-medium text-foreground truncate">
                  {rule.key}
                </span>
                <span className="text-muted-foreground shrink-0">
                  {formatConditionOperator(rule.op)}
                </span>
                <span
                  className="text-foreground tabular-nums truncate max-w-[76px]"
                >
                  {rule.value}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => handleRemoveRule(rule.id)}
                aria-label={`Remove ${rule.key} condition`}
                className="relative size-5 text-muted-foreground hover:text-foreground cursor-pointer shrink-0 before:absolute before:-inset-2 md:before:hidden"
              >
                <X className="size-3 shrink-0" strokeWidth={1.5} />
              </Button>
            </div>
          ))}
        </div>
      )}

      {isAdding && (
        <div className="mt-1.5 mx-0.5 rounded-md border border-border bg-muted/20 p-2 space-y-1.5">
          {hasDiscoveredFields ? (
            <div className="grid grid-cols-[minmax(0,1fr)_56px] gap-1">
              <Select value={activeFieldToken} onValueChange={setSelectedField}>
                <SelectTrigger
                  size="sm"
                  aria-label="Select metric or parameter"
                  className="w-full min-w-0 data-[size=sm]:h-7 px-2 font-mono text-11 bg-background border-border rounded-md cursor-pointer shadow-none"
                >
                  <SelectValue placeholder="Select field" />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="max-h-56 bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                >
                  {availableMetricKeys.length > 0 && (
                    <SelectGroup>
                      <SelectLabel className="px-2 py-1 text-10 font-sans font-medium text-muted-foreground">
                        Metrics
                      </SelectLabel>
                      {availableMetricKeys.map((k) => (
                        <SelectItem
                          key={`metric:${k}`}
                          value={`metric:${k}`}
                          className="font-mono text-11 py-1 px-2 rounded-sm"
                        >
                          {k}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                  {availableParamKeys.length > 0 && (
                    <SelectGroup>
                      <SelectLabel className="px-2 py-1 text-10 font-sans font-medium text-muted-foreground">
                        Hyperparameters
                      </SelectLabel>
                      {availableParamKeys.map((k) => (
                        <SelectItem
                          key={`param:${k}`}
                          value={`param:${k}`}
                          className="font-mono text-11 py-1 px-2 rounded-sm"
                        >
                          {k}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                </SelectContent>
              </Select>

              <Select
                value={op}
                onValueChange={(v) => {
                  const matched = CONDITION_OPERATORS.find((item) => item.value === v);
                  if (matched) setOp(matched.value);
                }}
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Comparison operator"
                  className="w-full data-[size=sm]:h-7 px-1.5 font-mono text-11 bg-background border-border rounded-md cursor-pointer shadow-none"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="min-w-[4.5rem] bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                >
                  {CONDITION_OPERATORS.map((item) => (
                    <SelectItem
                      key={item.value}
                      value={item.value}
                      className="font-mono text-11 py-1 px-2 rounded-sm"
                    >
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Tabs
                value={customScope}
                onValueChange={(v) => {
                  if (v === 'metric' || v === 'param') setCustomScope(v);
                }}
              >
                <TabsList className="h-6 w-full p-0.5 rounded-md">
                  <TabsTrigger value="metric" className="flex-1 h-5 text-11 rounded-xs shadow-none cursor-pointer">
                    Metric
                  </TabsTrigger>
                  <TabsTrigger value="param" className="flex-1 h-5 text-11 rounded-xs shadow-none cursor-pointer">
                    Parameter
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              <div className="grid grid-cols-[minmax(0,1fr)_56px] gap-1">
                <Input
                  type="text"
                  value={customKey}
                  onChange={(e) => setCustomKey(e.target.value)}
                  placeholder={customScope === 'metric' ? 'Metric name' : 'Parameter name'}
                  aria-label="Field name"
                  className="h-7 w-full min-w-0 px-2 font-mono text-11 bg-background border-border rounded-md"
                />
                <Select
                value={op}
                onValueChange={(v) => {
                  const matched = CONDITION_OPERATORS.find((item) => item.value === v);
                  if (matched) setOp(matched.value);
                }}
              >
                  <SelectTrigger
                    size="sm"
                    aria-label="Comparison operator"
                    className="w-full data-[size=sm]:h-7 px-1.5 font-mono text-11 bg-background border-border rounded-md cursor-pointer shadow-none"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    className="min-w-[4.5rem] bg-popover text-popover-foreground border border-border shadow-raised-200 rounded-md"
                  >
                    {CONDITION_OPERATORS.map((item) => (
                      <SelectItem
                        key={item.value}
                        value={item.value}
                        className="font-mono text-11 py-1 px-2 rounded-sm"
                      >
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="flex items-center gap-1">
            <Input
              type="text"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleCommitRule();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setIsAdding(false);
                }
              }}
              placeholder="Value"
              aria-label="Condition threshold value"
              className="h-7 flex-1 min-w-0 px-2 font-mono text-11 bg-background border-border rounded-md"
            />
            <Button
              type="button"
              size="sm"
              disabled={!canCommit}
              onClick={handleCommitRule}
              className="h-7 px-2.5 text-11 rounded-md shadow-none cursor-pointer shrink-0"
            >
              Add
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
