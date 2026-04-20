import { ReactNode } from 'react';
import InternalSidebar from './InternalSidebar';

export default function InternalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-screen bg-gray-900 text-white">
      <InternalSidebar />
      <main className="flex-1 overflow-y-auto p-8">{children}</main>
    </div>
  );
}
