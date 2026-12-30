import { createFileRoute, Outlet } from '@tanstack/react-router';

export const Route = createFileRoute('/(auth)')({
  component: AuthLayout,
});

/** The form beside a product still. */
function AuthLayout() {
  return (
    <div className="bg-background text-foreground grid min-h-svh lg:grid-cols-[5fr_6fr]">
      <main className="flex min-h-svh flex-col">
        <Outlet />
      </main>
      <img
        src="/media/auth.jpg"
        alt=""
        className="sticky top-0 hidden h-svh w-full object-cover lg:block"
      />
    </div>
  );
}
