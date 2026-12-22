import { zodValidator } from '@tanstack/zod-adapter';
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router';
import { z } from 'zod';
import { REQUEST_STATUSES, REQUEST_TYPES } from '@approveit/shared';
import { PageHeader } from '@/components/molecules/PageHeader';
import { AllRequests } from '@/features/admin/AllRequests';
import { useAuthStore } from '@/stores/auth';

const allRequestsSearchSchema = z.object({
  page: z.number().int().min(1).catch(1).default(1),
  pageSize: z.number().int().min(1).max(100).catch(20).default(20),
  type: z.enum(REQUEST_TYPES).optional().catch(undefined),
  status: z.enum(REQUEST_STATUSES).optional().catch(undefined),
  requesterId: z.string().max(64).optional().catch(undefined),
  from: z.string().max(40).optional().catch(undefined),
  to: z.string().max(40).optional().catch(undefined),
  search: z.string().max(120).optional().catch(undefined),
});

type AllRequestsSearch = z.infer<typeof allRequestsSearchSchema>;

export const Route = createFileRoute('/_app/all-requests/')({
  validateSearch: zodValidator(allRequestsSearchSchema),
  head: () => ({ meta: [{ title: 'All requests · Approvelt' }] }),
  beforeLoad: () => {
    const role = useAuthStore.getState().user?.role;
    if (role !== 'HR' && role !== 'ADMIN') throw redirect({ to: '/dashboard' });
  },
  component: AllRequestsPage,
});

function AllRequestsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  return (
    <>
      <PageHeader title="All requests" description="Every request across the organisation" />
      <AllRequests
        query={search}
        onQueryChange={(patch) =>
          void navigate({ search: (previous: AllRequestsSearch) => ({ ...previous, page: 1, ...patch }) })
        }
        onClear={() =>
          void navigate({
            search: { page: 1, pageSize: search.pageSize },
          })
        }
        onOpen={(id) => void navigate({ to: '/requests/$id', params: { id } })}
      />
    </>
  );
}
