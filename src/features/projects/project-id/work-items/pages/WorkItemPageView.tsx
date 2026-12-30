'use client';
import { useSyncExternalStore } from 'react';
import Topbar from '@/features/projects/project-id/work-items/components/layout/Topbar';
import { FilterPillsBar } from '@/features/projects/project-id/work-items/components/filters/FilterPillsBar';
import { BulkActionBar } from '@/features/projects/project-id/work-items/components/layout/BulkActionBar';
import { Modals } from '@/features/projects/project-id/work-items/components/layout/Modals';
import { ViewContainer } from '@/features/projects/project-id/work-items/components/layout/ViewContainer';
import { resolveStateId } from '@/features/projects/project-id/work-items/utils/item';
import { ErrorState } from '@/shared/components/ui/ErrorState';
import { Button } from '@/shared/components/ui/button';
import {
  WorkspaceRowListSkeleton,
  WorkspaceBoardSkeleton,
} from '@/shared/components/layout/WorkspaceSkeleton';
import { WorkItemsIcon } from '@/shared/components/icons';

type WorkItemPageViewProps = Record<string, any>;

const emptySubscribe = () => () => {};

export function WorkItemPageView({
  projectId, project, displayItems, allItems, labels, labelMap, viewMode, setViewMode, setModal, columns, selectedColumnIds, setSelectedColumnIds, toggleColumnFilter, assignees, members, selectedAssigneeIds, setSelectedAssigneeIds, toggleAssigneeFilter, selectedPriorities, togglePriorityFilter, removePriorityFilter, dueDateFilter, setDueDateFilter, clearAllFilters, totalActiveFilters, filters, toggleFilterItem, removeFilterItem, displayOptions, setDisplayOptions, displayOpen, setDisplayOpen, isLoading, isReadOnly, removeColumnFilter, removeAssigneeFilter, removeDueDateFilter, itemsByColumnId, activeFilteredItems, visibleColumns, currentUser, selectedIds, handleToggleSelect, handleSelectAll, handleOpenAddDialog, handleOpenEditDialog, handleDeleteCard, handleDuplicateCard, handleMoveCard, handleReorderCard, handleQuickUpdateItem, handleQuickUpdateItemFromCard, handleAssignExistingItemsToDate, updateDisplayProperty, isProjectEmpty, isError, error, onRetry, projectState, bulkDeleteMutation, handleClearSelection, handleBulkUpdateState, handleBulkUpdatePriority, handleBulkUpdateAssignee, handleBulkUpdateDueDate, handleBulkAddLabel, handleBulkDelete, activeModal, closeModal, handleCreateItem, handleSaveCard, handleItemDeleteConfirm
}: WorkItemPageViewProps) {
  const hasMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const showLoadingSkeleton = !hasMounted || isLoading;
  return (
    <div className="flex-1 flex flex-col h-full min-h-0 min-w-0 overflow-hidden bg-background">
      {/* Topbar Filter & Navigation */}
      <Topbar
        projectId={projectId}
        project={project}
        projectModules={(project as { modules?: string[] } | undefined)?.modules}
        title="Work Items"
        Icon={WorkItemsIcon}
        count={displayItems.length}
        items={allItems}
        labels={labels}
        viewMode={viewMode}
        onViewChange={setViewMode}
        columns={columns}
        selectedColumnIds={selectedColumnIds}
        onColumnFilterChange={setSelectedColumnIds}
        onToggleColumn={toggleColumnFilter}
        assignees={assignees}
        members={members}
        selectedAssigneeIds={selectedAssigneeIds}
        onAssigneeFilterChange={setSelectedAssigneeIds}
        onToggleAssignee={toggleAssigneeFilter}
        selectedPriorities={selectedPriorities}
        onTogglePriority={togglePriorityFilter}
        dueDateFilter={dueDateFilter}
        onDueDateFilterChange={setDueDateFilter}
        onClearAllFilters={clearAllFilters}
        totalActiveFilters={totalActiveFilters}
        filters={filters}
        onToggleFilter={toggleFilterItem}
        onRemoveFilter={removeFilterItem}
        displayOptions={displayOptions}
        onDisplayOptionsChange={setDisplayOptions}
        onPropertyToggle={updateDisplayProperty}
        displayOpen={displayOpen}
        onDisplayOpenChange={setDisplayOpen}
        onAddItem={() => setModal({ type: 'create' })}
        isLoading={isLoading}
        isReadOnly={isReadOnly}
      />
      {/* Filter Active Pills Bar */}
      <FilterPillsBar
        columns={columns}
        selectedColumnIds={selectedColumnIds}
        onRemoveColumn={removeColumnFilter}
        assignees={assignees}
        selectedAssigneeIds={selectedAssigneeIds}
        onRemoveAssignee={removeAssigneeFilter}
        selectedPriorities={selectedPriorities}
        onRemovePriority={removePriorityFilter}
        dueDateFilter={dueDateFilter}
        onRemoveDueDate={removeDueDateFilter}
        onClearAll={clearAllFilters}
        totalFiltersCount={totalActiveFilters}
        filters={filters}
        onToggleFilter={toggleFilterItem}
        onRemoveFilter={removeFilterItem}
        items={allItems}
        labels={labels}
      />
      {/* Main View Area Container */}
      <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden relative">
        {showLoadingSkeleton ? (
          hasMounted && (viewMode === 'list' || viewMode === 'table') ? (
            <WorkspaceRowListSkeleton variant="work-items" rows={10} />
          ) : (
            <WorkspaceBoardSkeleton columns={4} />
          )
        ) : isError && allItems.length === 0 ? (
          <ErrorState
            title="Unable to load work items"
            error={error}
            action={
              onRetry ? (
                <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                  Try again
                </Button>
              ) : undefined
            }
          />
        ) : (
          <ViewContainer
            viewMode={viewMode}
            isArchivedEmpty={false}
            isProjectEmpty={isProjectEmpty}
            hasActiveFilters={totalActiveFilters > 0 || Boolean(filters?.search?.trim())}
            onClearAllFilters={clearAllFilters}
            onCreateItemFromEmpty={() => {
              const defaultCol = columns.find((c: { isDefault?: boolean }) => c.isDefault) || columns[0];
              handleOpenAddDialog(defaultCol ? resolveStateId(defaultCol) : '');
            }}
            isReadOnly={isReadOnly}
            projectId={projectId}
            activeFilteredItems={activeFilteredItems}
            itemsByColumnId={itemsByColumnId}
            visibleColumns={visibleColumns}
            columns={columns}
            displayOptions={displayOptions}
            currentUserId={currentUser?.id}
            members={members}
            labels={labels}
            labelMap={labelMap}
            selectedIds={selectedIds}
            onToggleSelect={handleToggleSelect}
            onSelectAll={(ids) => handleSelectAll(ids || [])}
            onOpenAddDialog={handleOpenAddDialog}
            onOpenEditDialog={handleOpenEditDialog}
            onDeleteItem={handleDeleteCard}
            onDuplicateItem={handleDuplicateCard}
            onMoveItem={handleMoveCard}
            onReorderItem={handleReorderCard}
            onQuickUpdateItem={handleQuickUpdateItem}
            onQuickUpdateItemFromCard={handleQuickUpdateItemFromCard}
            onAssignExistingItemsToDate={handleAssignExistingItemsToDate}
            updateDisplayProperty={updateDisplayProperty}
            onDisplayOptionsChange={setDisplayOptions}
          />
        )}
      </div>
      {/* Floating Bulk Actions Bar */}
      <BulkActionBar
        projectId={projectId}
        selectedIds={selectedIds}
        totalCount={displayItems.length}
        columns={columns}
        members={members}
        labels={labels}
        onClearSelection={handleClearSelection}
        onUpdateState={handleBulkUpdateState}
        onUpdatePriority={handleBulkUpdatePriority}
        onUpdateAssignee={handleBulkUpdateAssignee}
        onUpdateDueDate={handleBulkUpdateDueDate}
        onAddLabel={handleBulkAddLabel}
        onDeleteSelected={handleBulkDelete}
        isUpdating={projectState.isBulkUpdating || bulkDeleteMutation.isPending}
      />
      {/* Modals & Dialogs Container */}
      <Modals
        modal={activeModal}
        onCloseModal={closeModal}
        onSelectItem={handleOpenEditDialog}
        columns={columns}
        members={members}
        project={project}
        projectId={projectId}
        allItems={allItems}
        isSaving={projectState.isSaving}
        isDeleting={projectState.status.isDeleting}
        isReadOnly={isReadOnly}
        onCreateItem={handleCreateItem}
        onSaveItem={handleSaveCard}
        onDeleteItem={handleDeleteCard}
        onConfirmDelete={handleItemDeleteConfirm}
        onDuplicateItem={() => {
          if (activeModal.type === 'detail' && activeModal.item.id) {
            handleDuplicateCard(activeModal.item);
          }
        }}
      />
    </div>
  );
}
