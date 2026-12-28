using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace SoundSpace.Core.SeedWorks
{
    public static partial class TextHelper
    {
        // Tạo slug từ tên: bỏ dấu tiếng Việt (và dấu các ngôn ngữ Latin khác), chữ thường, ký tự khác chữ / số thành "-".
        // Ví dụ "Chúng Ta Của Hiện Tại" → "chung-ta-cua-hien-tai". Tên toàn ký tự không phải Latin (tiếng Nhật...) trả về "".
        public static string ToSlug(string text)
        {
            var normalized = text.Trim().ToLowerInvariant().Replace('đ', 'd').Normalize(NormalizationForm.FormD);
            var builder = new StringBuilder(normalized.Length);
            foreach (var c in normalized)
            {
                if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                {
                    builder.Append(c);
                }
            }

            return NonSlugCharacters().Replace(builder.ToString(), "-").Trim('-');
        }

        [GeneratedRegex("[^a-z0-9]+")]
        private static partial Regex NonSlugCharacters();
    }
}
