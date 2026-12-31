## [2026-12-30] - GitHub Actions CI (nhánh feature/ci)
- **Thay đổi:** `.github/workflows/ci.yml`: viết lại từ mẫu .NET của GitHub thành 2 job chạy song song, frontend và backend.
- **Quyết định kỹ thuật / Fix lỗi:**
  - Chạy khi push / PR vào `develop` và `main`.
  - Frontend (Node 24): `npm ci` → Prettier → Vitest → build production.
  - Backend (.NET 8): build `SoundSpace.Api` (không dùng `SoundSpace.slnx` vì chứa đường dẫn riêng của máy) → `dotnet ef migrations has-pending-model-changes`. Bỏ `dotnet test` vì chưa có project test.
  - Không cần secret, không cần database.
- **Lưu ý kỹ thuật / Migration:** Không có migration. Nâng phiên bản EF Core thì sửa cả phiên bản `dotnet-ef` trong `ci.yml`.
- **Checklist [x] Các việc đã thực hiện:**
  - [x] Chạy thử các lệnh của workflow trong bản clone sạch trên Windows: OK
  - [ ] Người dùng commit, push, mở PR và xem kết quả trên tab Actions
- **Next steps:** Bắt buộc CI xanh mới được merge (branch protection); thêm `dotnet test` khi có project test. `main` đang chứa commit revert PR #20: phải revert lại commit revert đó trước khi merge `develop` vào `main`.

## [2026-12-28] - Giao diện Thêm / Sửa bài hát (nhánh feature/song-crud)
- **Thay đổi:**
  - FE mới: `features/admin/songs/song-form.ts` (/admin/songs/new, /admin/songs/:id/edit), `audio-upload-field.ts`, `audio-preview.ts`, `song-artist-picker.ts`; `shared/utils/validate-audio.ts`, `read-audio-duration.ts`. Sửa `song-list.ts` (nút thêm / sửa, thông báo), `admin.routes.ts`, `core/models/song.ts`, `song/media/album-admin.service.ts`.
  - BE: `GET api/admin/song/{id}/stream` (nghe thử cả bài ẩn), `GET api/admin/album` (`AlbumRepository.GetAllOrderedAsync`).
- **Quyết định kỹ thuật / Fix lỗi:**
  - Theo mẫu Stitch "Thêm / Sửa bài hát"; bỏ phần ngoài MVP (bản nháp / phát hành, explicit, timestamp / LRC, kênh phân phối, bản quyền / ISRC). Chỉ MP3 ≤ 20 MB; nhiều nghệ sĩ; thanh trượt thay sóng âm giả.
  - Thời lượng đọc bằng thẻ audio của trình duyệt trước khi upload; file hỏng bị chặn sớm.
  - File upload chưa lưu được theo dõi trong `pendingImages` / `pendingAudios` và xoá khi đổi file hoặc rời trang. Lưu lỗi status 0 / 5xx thì không xoá, tránh xoá nhầm file của bài đã lưu.
  - Bài Jamendo: không đổi file nhạc, hiện link ghi công + giấy phép.
- **Lưu ý kỹ thuật / Migration:** Không có migration. Cần chạy lại API để có 2 endpoint mới.
- **Checklist [x] Các việc đã thực hiện:**
  - [x] BE 2 endpoint; FE form thêm / sửa; `npx ng build` và `dotnet build -c Release` OK
  - [x] Báo cáo Obsidian `Task/Admin - content management.md`
  - [ ] Người dùng tự test, commit + PR
- **Next steps:** Hiển thị ghi công Jamendo ở player / trang bài hát; nối player với API stream.

## [2026-12-25] - Giao diện quản lý bài hát + khối Nhập từ Jamendo (nhánh feature/song-crud)
- **Thay đổi:**
  - FE mới: `features/admin/songs/song-list.ts` (/admin/songs), `jamendo-import.ts`; `core/admin/song-admin.service.ts`, `jamendo-admin.service.ts`; `core/models/song.ts`, `jamendo.ts`. Sửa `genre-admin.service.ts` (thêm `getAllGenres`), `admin.routes.ts` (bỏ `placeholder`).
  - BE: `GET api/admin/song/stats`; mới `SongStatsDto`; `ISongRepository`/`SongRepository.GetStatsAsync`.
- **Quyết định kỹ thuật / Fix lỗi:**
  - Theo mẫu Stitch "Quản lý bài hát & Jamendo"; bỏ phần ngoài MVP / không có dữ liệu (chờ duyệt, tăng trưởng, cấu hình API key trên web, độ trễ, đồng bộ hàng loạt / từng bài, nghe thử trong bảng). Thêm ẩn/hiện, chọn thể loại khi nhập, nhập nhiều bài, link ghi công.
  - Chỉ gọi Jamendo khi admin bấm tìm (giới hạn request); 12 bài/trang; phân trang theo `hasMore`.
  - Nghe thử phát thẳng link Jamendo bằng một thẻ `<audio>` chung, dừng khi rời trang, không cộng lượt phát.
- **Lưu ý kỹ thuật / Migration:** Không có migration mới. Cần chạy lại API để có `stats`; cần `JamendoSettings:ClientId`.
- **Checklist [x] Các việc đã thực hiện:**
  - [x] BE stats; FE trang bài hát + khối Jamendo; `npx ng build` và `dotnet build -c Release` OK
  - [x] Báo cáo Obsidian `Task/Admin - content management.md`
  - [ ] Người dùng đăng ký Jamendo client_id, tự test, commit + PR
- **Next steps:** Bổ sung màn Stitch "Thêm / Sửa bài hát" → form upload MP3 + ảnh bìa (API đã có); hiển thị ghi công Jamendo ở player / trang bài hát.

## [2026-12-22] - API CRUD bài hát + nguồn nhạc Jamendo (nhánh feature/song-crud)
- **Thay đổi:**
  - Entity: `Domain/Catalog/ContentSource.cs` (mới); `Song` thêm `Source`, `ExternalId`, `ExternalAudioUrl`, `ExternalUrl`, `LicenseUrl`, `AudioFilePath` nullable; `Artist` thêm `Source`, `ExternalId`; index unique (`Source`, `ExternalId`) cho cả hai.
  - API mới: `Controllers/AdminApi/SongController.cs` (`api/admin/song`: paging, get, POST, PUT, PUT visibility, DELETE), `Controllers/AdminApi/JamendoController.cs` (`api/admin/jamendo`: GET tracks, POST import); `Services/IJamendoService.cs`, `JamendoService.cs`; `ConfigOptions/JamendoSettings.cs`.
  - Models mới: `Catalog/SongInListDto`, `SongDto`, `CreateUpdateSongRequest`, `UpdateSongVisibilityRequest`; `Jamendo/*` (TrackDto, SearchResultDto, ImportRequest, ImportResultDto); `Player/SongAudioSourceDto`. `AudioStreamDto.ExpiresAt` → nullable.
  - Sửa: `Controllers/SongController.cs` (stream hỗ trợ Jamendo, thêm CancellationToken), `ISongRepository`/`SongRepository`, `IArtistRepository`/`ArtistRepository`, `IFileStorageService`/`R2FileStorageService` (`GetAudioFileSizeAsync`, `DeleteUnusedAudiosAsync`), `Program.cs`, `appsettingsexample*.json`; mới `SeedWorks/TextHelper.cs`, `SeedWorks/Constants/SongFilters.cs`.
- **Quyết định kỹ thuật / Fix lỗi:**
  - Jamendo: nhập metadata vào DB (Song + Artist có `Source = Jamendo`), phát bằng link stream Jamendo, KHÔNG chép MP3/ảnh lên R2 (điều khoản Jamendo cấm cache/lưu lại). Bắt buộc ghi công: tên nghệ sĩ + "Jamendo" + link `ExternalUrl`.
  - Import lấy lại dữ liệu từ Jamendo theo id (không tin client); nghệ sĩ khớp theo `ExternalId`, không theo tên; thể loại do admin chọn cho cả lần nhập; bài nhập là single.
  - Bài Local: kiểm tra key MP3 tồn tại trên R2 bằng HEAD + lấy `AudioFileSize` từ R2; `DurationSeconds` do frontend gửi.
  - `SetArtistsAsync` cập nhật theo diff (không xoá-thêm lại) để tránh lỗi EF trùng khoá đang theo dõi.
  - Thiếu `ClientId` không chặn khởi động; API Jamendo trả 400.
- **Lưu ý kỹ thuật / Migration:** Migration `AddContentSourceForJamendo` (tạo bằng `--configuration Release` vì VS khoá bin/Debug). Cần `JamendoSettings:ClientId` trong `appsettings.Development.json` (client_id test `709fa152` của Jamendo đã bị suspend). Swagger: action stream đổi tên `GetStreamUrlAsync`.
- **Checklist [x] Các việc đã thực hiện:**
  - [x] Entity + migration
  - [x] API CRUD bài hát (upload MP3 + ảnh bìa, ẩn/hiện, tìm kiếm, phân trang)
  - [x] API tìm / nhập bài Jamendo; stream hỗ trợ bài Jamendo
  - [x] Build Release OK; báo cáo Obsidian `Task/Admin - content management.md`
  - [ ] Người dùng đăng ký Jamendo client_id, tự test, commit + PR
- **Next steps:** Bổ sung màn Stitch "Quản lý bài hát" + khối "Nhập từ Jamendo" → giao diện quản lý bài hát (thêm API `stats` nếu màn có thẻ số liệu); hiển thị ghi công Jamendo ở player / trang bài hát.

## [2026-12-20] - Giao diện quản lý album (nhánh feature/album-crud)
- **Thay đổi:**
  - FE mới: `features/admin/albums/album-list.ts` (/admin/albums), `album-form.ts` (/admin/albums/new, /admin/albums/:id/edit), `album-tracklist.ts` (khối danh sách bài); `core/admin/album-admin.service.ts`; `core/models/album.ts`. Sửa `features/admin/admin.routes.ts`, `core/admin/artist-admin.service.ts` (thêm `getAllArtists`).
  - BE: paging album nhận `type` + `status` (thay `isActive`), thêm `GET api/admin/album/stats`; mới `AlbumStatsDto`, `SeedWorks/Constants/AlbumFilters.cs`; `AlbumInListDto` thêm `ArtistAvatarUrl`.
- **Quyết định kỹ thuật / Fix lỗi:**
  - Theo mẫu Stitch "Quản lý album" + "Thêm / Sửa album"; bỏ phần ngoài MVP (chờ duyệt / bản nháp / phát hành, stream, UPC/ISRC, thể loại, kênh phân phối, bản quyền, Live Album, Tác giả, Gắn hàng loạt, Thêm bài hát mới, xuất báo cáo).
  - Thẻ / nút lọc: Tổng / Đang hiển thị / Đang ẩn / Chưa có bài (`status=empty` = NOT EXISTS Songs); ô lọc Nghệ sĩ + Định dạng.
  - Lưu 2 bước: POST/PUT album → PUT `{id}/songs` chỉ khi danh sách đổi; bước 2 lỗi thì giữ id album vừa tạo (`albumId` linkedSignal) để lần lưu sau là sửa, không tạo trùng.
  - Danh sách bài chỉ đổi trên giao diện tới khi lưu; bài vừa gỡ được giữ trong kết quả tìm để thêm lại.
  - Đổi thứ tự: HTML5 drag & drop gốc + nút ↑/↓ cho bàn phím, thông báo `role="status"`; không thêm @angular/cdk.
  - Tìm bài debounce 300ms bằng `timer` + `switchMap` trong `rxResource`, chỉ tải khi khung kết quả mở.
  - Nút lưu trên thanh đầu trang `sticky top-16`, ngoài thẻ form → `form="album-form"`.
- **Lưu ý kỹ thuật / Migration:** Không có migration. API đang chạy trong Visual Studio khoá `bin` → build kiểm tra ra thư mục tạm (OK); cần chạy lại API để có `stats` + tham số mới.
- **Checklist [x] Các việc đã thực hiện:**
  - [x] BE: lọc type/status, stats, ảnh nghệ sĩ; build OK
  - [x] FE: danh sách, form, khối danh sách bài; `npx ng build` OK
  - [x] Cập nhật báo cáo API + thêm báo cáo giao diện vào Obsidian `Task/Admin - content management.md`
  - [ ] Người dùng tự test, commit + PR (gồm cả phần API CRUD album chưa commit)
- **Next steps:** API CRUD bài hát (upload MP3, gán nghệ sĩ qua SongArtists) → giao diện quản lý bài hát.

## [2026-11-27] - API CRUD album + gán nghệ sĩ, bài hát (nhánh feature/album-crud)
- **Thay đổi:**
  - Mới: `Core/Models/Catalog/AlbumDto.cs`, `AlbumInListDto.cs`, `CreateUpdateAlbumRequest.cs`, `AlbumSongDto.cs`, `UpdateAlbumSongsRequest.cs`; `Core/IRepositories/IAlbumRepository.cs`; `Data/Repositories/AlbumRepository.cs`; `Api/Controllers/AdminApi/AlbumController.cs`.
  - Sửa: `ISongRepository`/`SongRepository` (thêm `GetByAlbumIdAsync`, `GetByIdsAsync`, `GetAlbumSongsAsync`, `GetSingleSongsAsync`, nhận `IMapper`); `IUnitOfWork`/`UnitOfWork` (thêm `Albums`).
- **Quyết định kỹ thuật / Fix lỗi:**
  - API `api/admin/album`: paging (`keyword`, `artistId`, `isActive`), `{id}`, POST, PUT `{id}`, DELETE `?ids=`, GET/PUT `{id}/songs`, GET `single-songs`.
  - Gán nghệ sĩ = `Album.ArtistId` (nghệ sĩ chính), kiểm tra tồn tại → 400 "Nghệ sĩ không tồn tại.".
  - Gán bài = `PUT {id}/songs` gửi cả danh sách theo thứ tự → đặt `AlbumId` + `TrackNumber = vị trí + 1`; bài bị bỏ thành single; không nhận bài đang thuộc album khác.
  - Xoá album: tự gỡ bài (`AlbumId`/`TrackNumber` = null, vì FK SetNull không xoá TrackNumber) trong cùng `CompleteAsync`, rồi dọn ảnh bìa R2.
  - Tên nghệ sĩ / số bài / tên nghệ sĩ của bài điền bằng truy vấn phụ cho các dòng trong trang (không có navigation property).
  - **Giao diện quản lý album chưa làm:** Stitch chưa có màn quản lý / thêm-sửa album (theo quy tắc CLAUDE.md phải dừng và báo).
- **Lưu ý kỹ thuật / Migration:** Không có migration. `AlbumType` gửi dạng số (0 Single, 1 EP, 2 Album). Test cần tạo bài hát bằng SQL (chưa có API bài hát).
- **Checklist [x] Các việc đã thực hiện:**
  - [x] DTO + repository + controller album, gán bài hát
  - [x] `dotnet build` thành công (0 warning)
  - [x] Báo cáo vào Obsidian `Task/Admin - content management.md`
  - [ ] Người dùng tự test trên Swagger, commit + PR
- **Next steps:** Bổ sung màn Stitch "Quản lý album" + "Thêm / Sửa album" → làm giao diện `/admin/albums`; sau đó API CRUD bài hát.

## [2026-11-25] - Giao diện quản lý nghệ sĩ (nhánh feature/artist-crud)
- **Thay đổi:**
  - FE mới: `features/admin/artists/artist-list.ts` (/admin/artists), `artist-form.ts` (/admin/artists/new, /admin/artists/:id/edit); `features/admin/image-upload-field.ts`; `core/admin/artist-admin.service.ts`; `core/models/artist.ts`. Sửa `features/admin/admin.routes.ts`.
  - BE: `ArtistInListDto` thêm `SongCount`/`AlbumCount`; mới `ArtistStatsDto`, `SeedWorks/Constants/ArtistFilters.cs`; `IArtistRepository`/`ArtistRepository` thêm tham số `status`, `GetStatsAsync`, `FillCountsAsync`; `ArtistController` thêm `status` cho paging và `GET api/admin/artist/stats`.
- **Quyết định kỹ thuật / Fix lỗi:**
  - Theo mẫu Stitch "Quản lý nghệ sĩ" + "Thêm / Sửa nghệ sĩ"; bỏ phần ngoài MVP / chưa có dữ liệu (kiểm duyệt, verified, thể loại chính, mạng xã hội, lượt nghe, xuất báo cáo, thanh định dạng tiểu sử) — người dùng đã chọn.
  - Thẻ số liệu + bộ lọc đổi sang Tổng / Đang hiển thị / Nổi bật / Đang ẩn; bấm thẻ = lọc.
  - Đếm bài hát/album: không có navigation property → 2 truy vấn GROUP BY cho id trong trang hiện tại.
  - Form là trang riêng (không phải hộp thoại); id lấy qua `withComponentInputBinding`; thông báo thành công truyền về danh sách bằng router state (`Router.currentNavigation()`).
  - Ảnh upload ngay khi chọn; ảnh vừa upload chưa lưu bị xoá khi đổi ảnh, bỏ ảnh hoặc rời trang (`DestroyRef.onDestroy`).
  - Thanh lưu `sticky bottom-24` để nằm trên thanh phát nhạc.
- **Lưu ý kỹ thuật / Migration:** Không có migration.
- **Checklist [x] Các việc đã thực hiện:**
  - [x] BE: lọc + đếm + stats, `dotnet build` OK
  - [x] FE: danh sách, form thêm/sửa, ô upload ảnh, `npm run build` OK
  - [x] Báo cáo vào Obsidian `Task/Admin - content management.md`
  - [x] Người dùng tự test, commit + PR (gồm cả phần API CRUD nghệ sĩ chưa commit)
- **Next steps:** API CRUD album.

## [2026-11-21] - API CRUD nghệ sĩ + upload ảnh (nhánh feature/artist-crud-api)
- **Thay đổi:**
  - Mới: `Core/Models/Catalog/ArtistDto.cs`, `ArtistInListDto.cs`, `CreateUpdateArtistRequest.cs`; `Core/IRepositories/IArtistRepository.cs`; `Data/Repositories/ArtistRepository.cs`; `Api/Controllers/AdminApi/ArtistController.cs`.
  - Sửa: `IUnitOfWork`/`UnitOfWork` (thêm `Artists`); `IFileStorageService`/`R2FileStorageService` (thêm `DeleteUnusedImagesAsync`, inject `ILogger`); `GenreController` (bỏ `TryDeleteImageAsync` + `ILogger`, dùng hàm chung).
- **Quyết định kỹ thuật / Fix lỗi:**
  - API giống Genre: paging, get all, get by id, POST, PUT `{id}`, DELETE `?ids=`.
  - Bảng/ô chọn dùng `ArtistInListDto` (không Bio, không ảnh bìa); GET theo id + POST/PUT trả `ArtistDto` đầy đủ.
  - Upload ảnh dùng API sẵn có `POST api/admin/media/image?type=artists`; PUT/DELETE tự dọn `AvatarUrl`/`CoverImageUrl` cũ trên R2 sau khi lưu DB.
  - Không xoá nghệ sĩ còn album (Album.ArtistId Restrict) hoặc bài hát (SongArtist Restrict) → 400; FollowedArtist tự xoá (Cascade).
  - Paging sắp theo `DateCreated` giảm dần (giống TeduBlog); get all theo tên A–Z.
- **Lưu ý kỹ thuật / Migration:** Không có migration/package/config.
- **Checklist [x] Các việc đã thực hiện:**
  - [x] DTO + repository + controller nghệ sĩ, gom hàm dọn ảnh R2
  - [x] `dotnet build` thành công (0 warning)
  - [x] Báo cáo vào Obsidian `Task/Admin - content management.md`
  - [ ] Người dùng tự test trên Swagger, commit + PR
- **Next steps:** Giao diện quản lý nghệ sĩ ở `/admin/artists` (cần màn mẫu Stitch trước khi làm).

## [2026-11-20] - Giao diện quản lý thể loại (nhánh feature/genre-manage-interface)
- **Thay đổi:**
  - Mới: `features/admin/genres/genre-list.ts` (trang /admin/genres), `genre-form-dialog.ts` (thêm/sửa); `shared/components/confirm-dialog/confirm-dialog.ts`; `core/admin/genre-admin.service.ts`, `media-admin.service.ts`; `core/models/genre.ts`; `shared/utils/slugify.ts` (+ spec), `validate-image.ts`.
  - Sửa: `features/admin/admin.routes.ts` (route genres dùng GenreList); `features/settings/avatar-form.ts` (dùng `validate-image.ts` chung).
- **Quyết định kỹ thuật / Fix lỗi:**
  - Stitch chưa có màn quản lý thể loại → bảng theo màn "Quản trị" (cột Thao tác sửa/xoá), form theo phong cách trang Cài đặt.
  - Hộp thoại dùng `<dialog>` gốc (`showModal`): tự giữ focus, Esc đóng; trang cha bật/tắt bằng `@if`.
  - Slug tự sinh theo tên (bỏ dấu tiếng Việt) cho tới khi admin tự gõ slug; khi sửa giữ slug cũ.
  - Ảnh bìa upload ngay khi chọn (`POST api/admin/media/image?type=genres`); huỷ form / đổi ảnh khác / bỏ ảnh thì xoá ảnh vừa upload chưa lưu (`DELETE api/admin/media/image`). Ảnh cũ đã lưu do API PUT tự xoá.
  - Lỗi NG8022: không đặt thuộc tính `min`/`max` trên input có `[formField]` (Signal Forms tự gắn từ validator).
- **Lưu ý kỹ thuật / Migration:** Không có. Chưa chạy `npx ng test` cho `slugify.spec.ts` (người dùng tự test).
- **Checklist [x] Các việc đã thực hiện:**
  - [x] Trang danh sách + tìm kiếm + phân trang, form thêm/sửa, xoá có xác nhận
  - [x] `npm run build` thành công
  - [ ] Người dùng tự test, commit + PR
- **Next steps:** API CRUD nghệ sĩ (dùng lại ConfirmDialog, MediaAdminService, slugify).

## [2026-11-18] - API CRUD thể loại (nhánh feature/genre-crud-api)
- **Thay đổi:**
  - Mới: `Core/Models/Catalog/GenreDto.cs`, `CreateUpdateGenreRequest.cs`; `Core/IRepositories/IGenreRepository.cs`; `Data/Repositories/GenreRepository.cs`; `Api/Controllers/AdminApi/GenreController.cs`.
  - Sửa: `Core/SeedWorks/IRepository.cs`, `Data/SeedWorks/RepositoryBase.cs` (thêm `CancellationToken` cho `GetByIdAsync`/`GetAllAsync`); `IUnitOfWork`/`UnitOfWork` (thêm `Genres`, `CompleteAsync(CancellationToken)`, UnitOfWork nhận thêm `IMapper`).
- **Quyết định kỹ thuật / Fix lỗi:**
  - Theo `PostCategoryController` của TeduBlog: paging, get all, get by id, POST, PUT, DELETE nhiều id (`?ids=`).
  - Khác TeduBlog: PUT dùng route `{id}`; slug kiểm tra trùng + regex; POST/PUT trả `GenreDto`; lỗi trả mảng chuỗi tiếng Việt.
  - Không xoá thể loại còn bài hát (FK Restrict) → 400, khuyên ẩn bằng `IsActive`.
  - Đổi/bỏ ảnh bìa hoặc xoá thể loại thì xoá ảnh cũ trên R2 sau khi lưu DB (lỗi chỉ ghi log).
  - Sắp xếp theo `SortOrder` rồi `Name`, tìm theo tên bằng `ILike`.
- **Lưu ý kỹ thuật / Migration:** Không có migration, không thêm package/config. `SongRepository`/`SongController` chưa truyền `CancellationToken` (giữ nguyên code ổn định).
- **Checklist [x] Các việc đã thực hiện:**
  - [x] Repository + DTO + controller thể loại
  - [x] `dotnet build` thành công (0 warning)
  - [ ] Người dùng tự test trên Swagger, commit + PR
- **Next steps:** Giao diện CRUD thể loại ở `/admin/genres` (dùng `DataTable`, `Pagination`, upload ảnh qua `api/admin/media/image?type=genres`).
