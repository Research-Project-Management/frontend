import React from 'react';

export default function ExperimentsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-full w-full min-h-0 relative">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
        {children}
      </div>
    </div>
  );
}
