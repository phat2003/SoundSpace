namespace SoundSpace.Core.Domain.Catalog
{
    /// <summary>Nguồn của bài hát / nghệ sĩ.</summary>
    public enum ContentSource
    {
        /// <summary>Admin tự thêm, file nhạc upload lên Cloudflare R2.</summary>
        Local = 0,

        /// <summary>Nhập từ Jamendo (nhạc Creative Commons), phát bằng link stream của Jamendo, không lưu file trên R2.</summary>
        Jamendo = 1
    }
}
