type QuoteHealthVariant = 'default' | 'success' | 'warning' | 'danger' | 'info';

interface QuoteHealthInput {
  quoteReady?: boolean | null;
  quoteVerified?: boolean | null;
  missingQuoteFields?: string[] | null;
}

interface QuoteHealthPresentation {
  label: string;
  helper: string;
  variant: QuoteHealthVariant;
}

export interface ConnectionResultPresentation {
  title: string;
  variant: QuoteHealthVariant;
}

export function normalizeMissingQuoteFields(fields: string[] | null | undefined) {
  return (fields ?? []).map((field) => field.trim()).filter(Boolean);
}

export function formatMissingQuoteFields(fields: string[] | null | undefined) {
  const normalizedFields = normalizeMissingQuoteFields(fields);
  if (!normalizedFields.length) {
    return null;
  }

  return normalizedFields.map(formatMissingQuoteField).join(', ');
}

function formatMissingQuoteField(field: string) {
  return field === 'pickupWarehouse' ? 'kho lấy hàng' : field;
}

export function getAhamoveQuoteHealthPresentation({
  quoteReady,
  quoteVerified,
  missingQuoteFields,
}: QuoteHealthInput): QuoteHealthPresentation {
  const missingSummary = formatMissingQuoteFields(missingQuoteFields);

  if (quoteVerified === true) {
    return {
      label: 'Đã xác minh báo giá',
      helper: 'Lần kiểm tra gần nhất xác nhận hãng có thể báo giá.',
      variant: 'success',
    };
  }

  if (quoteReady === false) {
    return {
      label: 'Thiếu cấu hình báo giá',
      helper: missingSummary
        ? `Trường báo giá còn thiếu: ${missingSummary}.`
        : 'Cấu hình chưa đủ điều kiện báo giá.',
      variant: 'warning',
    };
  }

  if (quoteReady === true) {
    return {
      label: 'Đã đủ cấu hình báo giá',
      helper:
        quoteVerified === false
          ? 'Đã đủ trường bắt buộc nhưng chưa xác minh báo giá thành công.'
          : 'Đã đủ trường bắt buộc. Kiểm tra báo giá để xác minh phản hồi của hãng.',
      variant: 'info',
    };
  }

  return {
    label: 'Chưa rõ trạng thái báo giá',
    helper: 'Kiểm tra kết nối để cập nhật khả năng báo giá.',
    variant: 'default',
  };
}

export function getAhamoveConnectionResultPresentation({
  success,
  quoteReady,
  quoteVerified,
}: {
  success: boolean;
  quoteReady?: boolean | null;
  quoteVerified?: boolean | null;
}): ConnectionResultPresentation {
  if (!success) {
    return {
      title: 'Kết nối thất bại',
      variant: 'danger',
    };
  }

  if (quoteVerified === true) {
    return {
      title: 'Báo giá thành công',
      variant: 'success',
    };
  }

  if (quoteReady === false) {
    return {
      title: 'Đã kết nối, thiếu cấu hình báo giá',
      variant: 'warning',
    };
  }

  if (quoteReady === true) {
    return {
      title: 'Đã kết nối, đủ cấu hình báo giá',
      variant: 'info',
    };
  }

  return {
    title: 'Đã kết nối',
    variant: 'success',
  };
}
