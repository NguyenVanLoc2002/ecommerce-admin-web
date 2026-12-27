import { ForbiddenState } from '@/shared/components/feedback/ForbiddenState';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { useBreadcrumbLabel } from '@/shared/components/layout';
import { Button } from '@/shared/components/ui/Button';
import { CopyValueButton } from '@/shared/components/ui/CopyValueButton';
import { SkeletonForm } from '@/shared/components/feedback/Skeleton';
import { ErrorCard } from '@/shared/components/feedback/ErrorCard';
import { NotFoundState } from '@/shared/components/feedback/NotFoundState';
import { AppError } from '@/shared/types/api.types';
import { routes } from '@/constants/routes';
import { useProduct } from '../hooks/useProduct';
import { VariantPanel } from '../components/VariantPanel';

export function ProductVariantsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const productId = id ?? '';

  const { data: product, isLoading, isError, error, refetch } = useProduct(productId);

  const isNotFound =
    isError && error instanceof AppError && error.code === 'PRODUCT_NOT_FOUND';

  useBreadcrumbLabel(
    routes.products.detail(productId),
    isNotFound ? 'Không tìm thấy' : (product?.name ?? 'Đang tải…'),
  );

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="p-6">
          <SkeletonForm fields={4} />
        </div>
      </AdminLayout>
    );
  }

  if (error instanceof AppError && error.code === 'FORBIDDEN') {
    return <AdminLayout><ForbiddenState /></AdminLayout>;
  }

  if (isNotFound) {
    return (
      <AdminLayout>
        <div className="p-6">
          <NotFoundState
            title="Không tìm thấy sản phẩm"
            message="Sản phẩm không tồn tại hoặc đã bị xóa."
          />
        </div>
      </AdminLayout>
    );
  }

  if (isError) {
    return (
      <AdminLayout>
        <div className="p-6">
          <ErrorCard onRetry={() => void refetch()} />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="min-w-0 space-y-5">
        <PageHeader
          title="Quản lý biến thể"
          description={product?.name}
          actions={
            <>
              <CopyValueButton value={productId} label="Sao chép ID" />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate(routes.products.detail(productId))}
                leftIcon={<ArrowLeft className="h-4 w-4" />}
              >
                Về chi tiết sản phẩm
              </Button>
            </>
          }
        />

        <VariantPanel productId={productId} productMedia={product?.media ?? []} />
      </div>
    </AdminLayout>
  );
}
