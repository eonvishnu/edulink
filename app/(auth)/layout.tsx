import React from 'react';

/**
 * The (auth) layout is used for the Login, Register, or Forgot Password pages.
 * It is a "Clean Layout" which means it does NOT include the Sidebar or Topbar.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen w-full bg-slate-50 flex items-center justify-center p-4">
      {/* This wrapper ensures that any page inside the (auth) group 
         is centered and has the consistent slate background 
      */}
      <div className="w-full flex justify-center items-center">
        {children}
      </div>
    </div>
  );
}