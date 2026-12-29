import { z } from 'zod';

z.setErrorMap((issue, context) => {
  switch (issue.code) {
    case z.ZodIssueCode.invalid_type:
      if (context.data === undefined) return { message: 'Vui lòng điền thông tin này.' };
      return { message: issue.expected === 'number' ? 'Vui lòng nhập số hợp lệ.' : 'Dữ liệu không đúng định dạng.' };
    case z.ZodIssueCode.invalid_string:
      if (issue.validation === 'email') return { message: 'Địa chỉ email chưa đúng định dạng.' };
      if (issue.validation === 'url') return { message: 'Đường dẫn chưa đúng định dạng.' };
      return { message: 'Dữ liệu không đúng định dạng.' };
    case z.ZodIssueCode.invalid_date:
      return { message: 'Ngày không hợp lệ.' };
    case z.ZodIssueCode.invalid_enum_value:
      return { message: 'Vui lòng chọn một giá trị hợp lệ.' };
    case z.ZodIssueCode.too_small:
      if (issue.type === 'string') return { message: `Nhập ít nhất ${issue.minimum} ký tự.` };
      if (issue.type === 'array') return { message: `Chọn ít nhất ${issue.minimum} mục.` };
      return { message: `Giá trị phải ${issue.inclusive ? 'từ' : 'lớn hơn'} ${issue.minimum}.` };
    case z.ZodIssueCode.too_big:
      if (issue.type === 'string') return { message: `Nhập tối đa ${issue.maximum} ký tự.` };
      if (issue.type === 'array') return { message: `Chọn tối đa ${issue.maximum} mục.` };
      return { message: `Giá trị phải ${issue.inclusive ? 'nhỏ hơn hoặc bằng' : 'nhỏ hơn'} ${issue.maximum}.` };
    default:
      return { message: 'Giá trị chưa hợp lệ. Vui lòng kiểm tra lại.' };
  }
});
