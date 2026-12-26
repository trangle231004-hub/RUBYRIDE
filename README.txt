RUBYRIDE V3 - HOP DONG + THANH TOAN + GIA HAN + TRA XE

CAP NHAT BAN NAY
1) Giai nen thu muc rubyride-v3.
2) Mo config.js va dan Supabase Publishable/anon key vao supabaseAnonKey.
   Project URL da duoc dien san.
   KHONG su dung service_role/secret key.
3) Tai ca thu muc rubyride-v3 len Netlify de cap nhat website.
4) Dang nhap bang tai khoan RubyRide trong Supabase Auth.

CHUC NANG
- Dang nhap Supabase Auth.
- Quan ly xe: doc, them, sua, tim kiem va loc xe.
- Trang chu: hien thi so xe dang cho thue, xe dang ranh va cac luot thue dang hoat dong.
- Nhac han tra: trang chu canh bao xe qua han/den han trong 24 gio; hop dong sap den han co nut mo WhatsApp voi tin nhan da soan de nhan vien kiem tra va bam gui. Ung dung khong tu dong gui tin nhan.
- Lich tra: loc hop dong theo xe qua han, den han hom nay, 7 ngay tiep theo hoac tat ca; neu hop dong co nhieu xe, lich loc theo tung han tra cua xe.
- Hop dong: hien thi hop dong dang hoat dong va lich su hop dong da hoan tat; moi the hop dong co the bam de xem chi tiet.
- Tim khach hang: nhap ten hoac so dien thoai; ung dung truy van Supabase theo tu khoa va gioi han ket qua, khong tai toan bo danh sach khach hang ve may.
- Chon khach hang: thong tin ho ten, so dien thoai, giay to, quoc tich va dia chi tu dong dien; co the kiem tra/chinh sua truoc khi tao hop dong.
- Tao hop dong: chon khach hang co san hoac them khach hang moi; chon mot hoac nhieu xe dang ranh; chon han tra; nhap gia/ngay thu cong neu can; nhap giam gia va tien khach thanh toan truoc.
- Chi tiet hop dong: xem khach hang, giay to/anh dinh kem, cac xe, thoi gian thue, han tra, tong tien sau giam gia, da thu, con phai thu va tien coc dang giu.
- Thanh toan them: ghi nhan khoan tien khach tra bo sung, phuong thuc va ghi chu; co the thu no ca sau khi hop dong da hoan tat.
- Gia han: chon han tra moi, nhap so ngay va tien gia han; tien gia han duoc cong vao gia tri hop dong.
- Tra xe: xac nhan tung xe; nhap so tien coc thuc te hoan lai neu co; he thong cap nhat ngay tra, tinh lai so ngay thue, chuyen xe ve Dang ranh va tu dong hoan tat hop dong khi tat ca xe da tra.
- Tao hop dong goi RPC public.v3_create_contract_with_discount trong Supabase. Thoi diem bat dau thue do RPC lay theo thoi diem hien tai; han tra gui kem mui gio ISO.
- Neu quy tac gia khong khop, nhap gia/ngay cho tung xe. Gia nhap tay se duoc dong bang tren dong xe cua hop dong.

LUU Y KIEM THU
- Chuc nang tao hop dong phu thuoc RPC v3_create_contract va RLS dang co trong Supabase. Ban giao dien khong tu tao hop dong neu RPC bao loi.
- Neu mot xe khong co quy tac gia phu hop, can nhap gia/ngay cho xe do. Khong tu dong ap gia 0.
- Chi cac xe co trang thai Dang ranh moi duoc hien trong danh sach chon.
- Neu loi tao hop dong, doc noi dung loi hien ngay trong hop thoai va gui lai cho tro ly de xu ly.
- Cac thao tac thanh toan/gia han/tra xe can chay migration SQL kem theo truoc khi su dung.

BAO MAT
- Ung dung khong tu xoa du lieu; chi thao tac xoa hop dong sau khi nguoi dung xac nhan moi xoa cac du lieu lien quan da neu.
- Neu config.js tren may da co key, hay giu lai key do; neu khong, dan lai Publishable/anon key truoc khi deploy.
- Tuyet doi khong dung service_role/secret key o phia trinh duyet.
- Bucket tai lieu khach hang van la private; khong dua giay to nhay cam len cho den khi kiem thu Storage voi tai khoan dang nhap that.


CẬP NHẬT TẠO HỢP ĐỒNG
- Chọn khách hàng cũ hoặc bật “Thêm khách hàng mới”; dropdown khách cũ không còn bắt buộc khi tạo mới.
- Có thể chụp/tải ảnh CCCD hoặc Passport. OCR chạy trên trình duyệt để gợi ý họ tên, loại và số giấy tờ; cần kiểm tra lại trước khi lưu.
- Ảnh giấy tờ được tải lên bucket riêng rubyride-private và tạo bản ghi customer_documents. Khi RPC trả về ID hợp đồng, ứng dụng cũng liên kết ảnh vào contract_documents.
- Xe được chọn qua dropdown; các xe đã chọn hiện bên dưới với giá/ngày và nút Xóa.
- Hai trường tiền cọc có chú thích phân biệt số tiền yêu cầu và số tiền thực nhận.

LƯU Ý QUAN TRỌNG
- OCR dùng thư viện Tesseract.js và tải dữ liệu ngôn ngữ từ CDN khi sử dụng; cần kết nối Internet. Kết quả OCR chỉ là gợi ý, luôn đối chiếu giấy tờ gốc.
- Việc lưu ảnh yêu cầu bucket rubyride-private và Storage policies đã cấu hình đúng. Nếu chính sách hoặc cấu trúc bảng customer_documents / contract_documents không khớp, ứng dụng sẽ báo ảnh chưa lưu được; hợp đồng vẫn được tạo nếu RPC thành công.
- Chưa xác nhận tích hợp OCR trên mọi mẫu CCCD/Passport thực tế.


MIGRATION SQL BAT BUOC CHO NGHIEP VU HOP DONG
1) Dang nhap Supabase Dashboard > SQL Editor.
2) Mo file SUPABASE_CONTRACT_OPERATIONS.sql trong goi ZIP, sao chep toan bo noi dung va chay mot lan.
3) File nay tao 3 RPC: v3_add_contract_payment, v3_extend_contract_vehicle, v3_return_contract_vehicle. Khong xoa hay tao lai cac bang du lieu hien co.
4) Chay them file SUPABASE_CONTRACT_DISCOUNTS.sql de tao cot giam gia va RPC tao hop dong co giam gia/thanh toan truoc.
5) Chay them file SUPABASE_RETURN_REFUND.sql de cap nhat RPC tra xe, ho tro hoan tien cho khach va ghi nhan hoan tien.
6) Sau khi SQL chay thanh cong, deploy thu muc rubyride-v3 len Netlify.
7) Dang xuat/dang nhap lai neu can, sau do test tren mot hop dong thu nghiem.

CAP NHAT GIAM GIA VA TIEN KHACH THANH TOAN TRUOC
- Chay SUPABASE_CONTRACT_DISCOUNTS.sql sau SUPABASE_CONTRACT_OPERATIONS.sql va SUPABASE_MODEL_PRICE_RULES.sql, truoc khi deploy giao dien moi.
- Neu chay lai SUPABASE_CONTRACT_OPERATIONS.sql, chay lai file giam gia nay sau cung de cap nhat bao cao cong no.
- Giam gia duoc tru khoi tien thue ban dau; phi gia han ve sau khong ap dung giam gia.
- Tien khach thanh toan truoc duoc ghi nhan la khoan thu tien thue, khong phai tien coc hoan lai.
- Du lieu tien coc cua cac hop dong cu duoc giu nguyen, khong chuyen doi thanh giam gia.

HOAN TIEN VA TRANG THAI THANH TOAN
- Chay SUPABASE_RETURN_REFUND.sql sau SUPABASE_CONTRACT_OPERATIONS.sql de them truong hoan tien cho khach khi tra xe.
- Lua chon Hoan tien cho khach duoc ghi thanh payment_type='refund', lam giam tong tien hop dong va cong no tuong ung.
- Lua chon Tien coc hoan lai van chi giam tien coc dang giu, khong lam giam tong tien thue.
- Tren danh sach va chi tiet hop dong se hien thi Da thanh toan hoac Chua thanh toan du va so tien con thieu.

XOA HOP DONG VINH VIEN
- Muon bat nut "Xoa hop dong", chay file SUPABASE_DELETE_CONTRACT.sql trong Supabase SQL Editor truoc khi deploy.
- Thao tac xoa hop dong, cac luot thue, gia han, thanh toan va lien ket tai lieu; xe dang thue duoc tra ve trang thai Dang ranh.
- Anh hop dong duoc don khoi Storage sau khi xoa. Ho so khach hang va anh giay to khach hang van duoc giu lai.
- Day la thao tac khong the hoan tac; can xac nhan trong chi tiet hop dong.

KIEM THU CAN LAM
- Tim khach theo ten va theo so dien thoai; chon ket qua va kiem tra cac truong duoc dien.
- Tao hop dong voi khach moi va voi khach cu.
- Thu tien bo sung va kiem tra tong da thu/con no.
- Gia han mot xe va kiem tra han tra moi/tien gia han.
- Tra mot xe trong hop dong nhieu xe; kiem tra xe do ve Dang ranh trong khi hop dong van con mo.
- Tra xe cuoi cung; kiem tra hop dong chuyen sang Da hoan tat.
- Neu co hoan coc, nhap dung so tien thuc te hoan. He thong khong tu dong hoan coc.


CAP NHAT BANG GIA THEO DONG XE
- Form them/sua xe chi co 3 dong xe: Evo Grand Lite 50cc, Evo Max (70cc-doi tru), Evo Max Lite (50-doi tru).
- Quy tac gia co the gan rieng cho mot dong xe. Uu tien ap dung: dong xe > loai xe > bang gia chung.
- Moi dong xe co bo quy tac gia rieng; sua gia cua dong nao chi anh huong dong do.
- Bang gia xe may dien cu duoc giu lam muc du phong cho cac xe co ten dong cu chua duoc chuan hoa.
- Gia moi phai tu 1.000 dong va la boi so cua 1.000 dong de tranh nhap sai don vi.
- Form xe co them Ma so cop xe va So khung; bien so khong bat buoc.
- Chay SUPABASE_VEHICLE_DETAILS.sql de them cot ma cop/so khung truoc khi deploy phien ban giao dien moi.
- De bat tinh nang nay tren Supabase, chay file SUPABASE_MODEL_PRICE_RULES.sql trong SQL Editor truoc khi deploy giao dien.
- File migration rieng them cot vehicle_model, cap nhat RPC tao hop dong va sao chep gia Xe may dien sang cac dong xe neu chua co quy tac rieng. Khong sua hop dong da tao; co the chay lai an toan.
- Sau khi deploy, vao tab Bang gia va chon mot trong ba dong xe. Them/sua quy tac chi anh huong dong xe dang chon.

OCR VA DU LIEU GIAY TO
- OCR chay tren trinh duyet bang Tesseract.js, xu ly anh truoc khi nhan dien va chi tu dong dien so CCCD khi tim duoc mot ung vien 12 chu so ro rang.
- Ho chieu uu tien doc so tu dong MRZ hoac dong co nhan Passport No. OCR co the doc sai; bat buoc doi chieu anh goc.
- So dien thoai khong co tren hau het CCCD/Passport, nen nguoi dung phai nhap rieng.
- Anh giay to nam trong bucket rubyride-private; lien ket xem anh trong chi tiet hop dong la signed URL co thoi han 30 phut.

GHI CHU TAI CHINH
- Da thu gom cac khoan tien vao, bao gom tien coc; hoan coc duoc tinh la dong tien ra.
- Con phai thu = tong gia tri hop dong (bao gom tien gia han) tru tien da thu rong.
- Tien coc dang giu duoc hien rieng va khong tu dong xem la doanh thu thue xe.


CAP NHAT OCR - BAN NANG CAP
- OCR van chay truc tiep tren trinh duyet bang Tesseract.js, khong gui anh den dich vu OCR ben ngoai va khong can API key.
- Da tang kich thuoc xu ly anh, tang tuong phan va tao them mot ban anh nhi phan de thu nhan dien.
- OCR thu toi da 3 cach doc (khoi van ban, nhan dien theo vung, anh nhi phan) trong cung mot worker de giam viec tai lai bo ngon ngu.
- Uu tien trich xuat ho ten va so CCCD 12 chu so; Passport van co ho tro doc so ho chieu/MRZ co ban.
- Ket qua duoc dien vao bieu mau de nhan vien doi chieu. OCR khong tu dong xac thuc danh tinh va co the doc sai neu anh mo, lo sang, mat goc hoac giay to bi che.
- Khi chup: dat giay to tren nen phang, chup thang mat giay, du sang, tranh bong den/loe, giu tron 4 goc va de chu chiem phan lon khung hinh.
- Neu khong doc duoc, nhap ho ten/so CCCD thu cong; anh goc van duoc giu de tai len bucket private khi luu ho so.


CAP NHAT OCR - BAN SUA LOI DOC GIAY TO (v3.1)
- Sua loi chinh: bo phan tich cu so khop nhan "Ho va ten", "So" theo dung dau tieng Viet nen bo sot khi OCR doc lech dau. Ban moi bo dau khi so khop nhan, nhung van giu ten co dau neu OCR doc duoc.
- Sua loi so CCCD bi dinh chu "O" trong nhan "No" thanh so 0.
- Tien xu ly anh tot hon (keo gian tuong phan + nhi phan thich ung), tu xoay anh neu chup doc/nguoc, thu nhieu che do doc.
- Doc them dong MRZ (mat sau CCCD, trang anh Passport) de lay ten + so giay to.
- Cho phep toi da 2 anh (mat truoc + mat sau). Ket qua cua cac anh duoc gop lai.
- Moi anh co dau X de xoa. Xoa anh se xoa luon thong tin OCR da dien (khong dung vao o ban da tu go), sau do chup lai.
- Tach 2 nut: "Chup anh" (mo camera) va "Chon tu may" (chon tu thu vien).
- Service worker doi sang network-first + tang phien ban cache, tranh tinh trang deploy xong van thay ban cu.
- Thu vien Tesseract.js ghim phien ban 5.1.1, co du phong CDN.
- LUU Y KHI DEPLOY: config.js trong goi nay de trong supabaseAnonKey. Giu lai file config.js cu cua ban (co key) khi tai len Netlify.


CAP NHAT OCR - HO CHIEU NUOC NGOAI (v3.2)
- Doc dong MRZ o day trang anh ho chieu bang luot OCR rieng: cat phan day anh, phong to, chi cho phep A-Z, 0-9 va "<".
- Kiem tra so ho chieu bang ma kiem tra ICAO 9303; neu sai dung 1 ky tu hay nham (O/0, I/1, B/8...) thi tu sua khi chi co duy nhat mot cach sua khop.
- Bo ky tu rac "KKK..." (OCR doc nham dau "<" o cuoi dong ten) khoi ho ten.
- Ho ten khach nuoc ngoai theo thu tu "TEN HO" (vi du TIMUR GORODNYI). Quoc tich tu dien theo ma nuoc (RUS -> Nga, v.v.).
- Anh nho duoc phong to toi da 5 lan (truoc day chi 2 lan) de chu MRZ du lon.
- Ho chieu khong con lay "ten doan" tu dong chu in hoa (de tranh dien nham "RUSSIAN FEDERATION").
- Han che: ten viet bang chu Cyrillic/Han/Thai khong duoc doc; chi doc ten Latin tu MRZ. Ho chieu khong co MRZ doc duoc se can nhap tay.


CAP NHAT OCR - DOC BANG GEMINI (v3.3)
- Anh giay to duoc gui toi Supabase Edge Function "ocr-document" (da duoc trien khai san len project), ham nay goi Gemini API (goi mien phi) de doc CCCD/Passport moi quoc gia, ke ca chu Cyrillic/Han/Thai.
- Neu Gemini loi/het han muc/chua co key, app tu dong dung OCR tren may (Tesseract) va hien ly do ngay duoi anh.
- Ham chi cho nguoi da dang nhap goi (chan anon key).
- THIET LAP 1 LAN: Supabase Dashboard > Edge Functions > Secrets > them GEMINI_API_KEY = key lay tu https://aistudio.google.com/apikey
  (tuy chon: GEMINI_MODEL = "gemini-2.5-flash,gemini-2.5-flash-lite" de doi model).
- Tat doc bang Gemini: them cloudOcr: false vao config.js.
- Luu y rieng tu: o goi mien phi, Google co the dung noi dung gui len de cai thien san pham (khong ap dung EU/UK/Thuy Si).
- Giu nguyen config.js cu cua ban khi deploy.


CAP NHAT V3.4 - BANG GIA, THONG KE, THU CHI, TRA XE / GIA HAN
*** BAT BUOC CHAY 1 LAN: SUPABASE_CONTRACT_OPERATIONS.sql ***
  Supabase Dashboard > SQL Editor > New query > dan toan bo file > Run.
  Truoc do database CHUA co ham thanh toan / gia han / tra xe nen cac nut nay se bao loi.
  File chay lai nhieu lan van an toan.
- Cac ham moi: v3_add_contract_payment (them loai khoan thu: tien thue / tien coc / khac),
  v3_extend_contract_vehicle, v3_return_contract_vehicle, v3_report_summary (bao cao).
- Bang gia: them / sua / bat-tat / xoa quy tac gia theo loai xe va so ngay thue; chan quy tac chong nhau
  (neu khong, tao hop dong se bao loi "co nhieu bang gia cung phu hop"). Quy tac da dung trong hop dong thi Tat thay vi Xoa.
- Thong ke: doanh thu hop dong, loi nhuan tam tinh, thuc thu tien thue, chi phi, coc dang giu, cong no, bieu do 6 thang,
  doanh thu theo xe, chi phi theo nhom. Loc: hom nay / thang nay / thang truoc / nam nay / tuy chon.
- Chi phi: them / sua / xoa ngay trong man Thong ke.
- Chi tiet hop dong: form "Thu tien them" luon hien, chon duoc loai khoan thu (vi du thu them tien coc).
- Quy tac tinh tien khi tra xe: so ngay tinh lai theo thoi gian thue thuc te (moi 24 gio = 1 ngay, toi thieu 1 ngay).
  Phan gia han chua dung het khong bi tinh; tra tre khong tu cong phu phi (nhap tay bang "Thu tien them" neu can).
  Tong tien hop dong da duoc sua de khong cong trung tien gia han cua xe da tra.
- Giu nguyen config.js cu cua ban khi deploy.


CAP NHAT V3.5
*** CHAY LAI SUPABASE_CONTRACT_OPERATIONS.sql (an toan chay lai) TRUOC KHI DUNG BAN MOI ***
1. Tao hop dong: them "Ngay bat dau thue" (chon qua khu de nhap khach dang thue tu truoc; han tra co the da qua han).
   Hien gia theo bang gia ngay khi chon xe (so ngay x gia/ngay = thanh tien) + tam tinh tong. Co the nhap gia tay de ghi de.
2. Anh: chup/chon "Anh hop dong giay" (toi da 4) khi tao hop dong va them/xoa sau trong chi tiet hop dong.
   Anh CCCD/Passport hien trong chi tiet hop dong. Anh duoc nen (toi da 2000px) truoc khi luu.
   SUA LOI: truoc day anh giay to khong luu duoc vi ocr_status="completed" bi database tu choi (chi cho pending/reviewed/failed).
3. Loi nhap tien: o tien dung min=1 + step=1000 nen trinh duyet chi nhan 1001, 2001... (vi du 150001). Da sua thanh min=0; hien "= 150.000 ₫" duoi o nhap.
   File SQL co 2 lenh sua du lieu cu (150001 -> 150000) cho bang gia va gia thue trong hop dong.
4. Hop dong chia tab: Dang thue / Qua han / Da tra / Tat ca (co so luong). Qua han = con xe chua tra va da qua han tra.
5. Gia han: hien ngay bat dau thue, ngay tra cu; nhap so ngay -> tu hien "Ngay tra moi" = ngay tra cu + so ngay;
   tien goi y = gia/ngay x so ngay (sua duoc). Sau khi luu, chi tiet hop dong hien ngay tra moi va lich su gia han.
   Database cho phep gia han ca hop dong da qua han.


CAP NHAT V3.6
*** CHAY LAI SUPABASE_CONTRACT_OPERATIONS.sql (can cho chuc nang Doi xe va Sua ngay/gia) ***
1. Dien thoai: o nhap font 16px + maximum-scale=1 + touch-action (khong tu zoom khi nhap, khong zoom khi cham 2 lan).
2. Popup: dau X luon dinh tren cung khi cuon; khoa cuon nen khi mo popup (het bi xe dich); Ngay thue / Han tra / Tong so ngay moi o 1 dong rieng.
3. Tao hop dong: Tong so ngay. Nhap ngay thue + han tra -> tu tinh so ngay; nhap ngay thue + so ngay -> tu ra han tra. Ngay thue mac dinh la bay gio. Deu sua duoc.
4. Chi tiet hop dong: nut but (icon) de sua khach (ten, SDT, giay to, dia chi...), tien coc, ghi chu, va ngay thue/han tra/gia moi xe.
   Muc Ghi chu rieng (luu nhanh). Nut "Doi xe" (chi chon xe dang ranh; xe cu ve Dang ranh hoac Bao tri neu xe hu; ghi lai vao ghi chu).
5. Nut quay lai (<-) tren thanh tren cung; nut Back cua dien thoai cung quay ve trang truoc (dang mo popup thi Back chi dong popup).
6. Trang chu: o tim kiem hop dong dang thue (ten, SDT, ma xe, bien so, ma hop dong, so giay to, ghi chu...) + loc theo ngay (1 ngay hoac tu-den; tinh theo Ngay thue hoac Han tra).
7. Trang Hop dong: "Tat ca" len dau (mac dinh), o tim kiem + dropdown trang thai (Tat ca, Dang thue, Sap het han, Qua han, Da tra); so luong tren chip theo tu khoa.
   Hop dong moi tao / gia han / tra xe / sua se len dau (ca trang chu va trang Hop dong).
8. Nut Chinh sua / Tat-Bat / Xoa la icon. Menu dung icon SVG moi.


CAP NHAT V3.7
*** CHAY LAI SUPABASE_CONTRACT_OPERATIONS.sql (khuyen nghi; phan sua du lieu + chot chan trang thai xe da duoc ap dung san) ***
1. Xe moi tao len dau danh sach (sap theo ngay tao). Them nut xoa xe (co hoi xac nhan; xe dang thue hoac da co lich su hop dong se khong xoa duoc va co giai thich).
2. Nut quay lai da bo khoi header. Chi tiet hop dong gio la TRANG rieng, nut "Quay lai" nam o CUOI trang va quay ve dung trang truoc do.
3. Popup: tieu de + nut X co dinh phia tren (khong che noi dung), noi dung cuon rieng, nut Luu/Huy co dinh phia duoi. Chu gon hon, cac o cach nhau, o nhap mau trang tren nen hong nhat.
4. Dau * do cho truong bat buoc (xe: ma xe, dong xe, bien so, loai xe, trang thai; khach: ho ten, so giay to; hop dong: ngay thue, han tra, tong so ngay, khach, xe).
5. Kiem tra du lieu tieng Viet, bao loi ngay duoi tung o (o loi doi mau do). Loi tu server (tieng Anh) duoc dich sang tieng Viet de hieu.
6. Trang xe: o tim kiem ben trai + dropdown trang thai ben phai (khong con thanh chip bi tran), hien "Trang thai (so luong)".
7. Trang hop dong: bo cac chip, chi con dropdown + o tim kiem, hien "Trang thai (so luong)" cua trang thai dang loc.
8. Thong bao thanh cong/loi noi o phia tren man hinh (them xe, sua xe, xoa xe, tao hop dong, khach moi, bang gia, chi phi...).
9. Bam X / Huy khi da nhap du lieu -> hoi "Dong ma khong luu?". Xoa / tat / bat / tra xe deu co hop thoai xac nhan.
10. Loi "idx_v3_one_active_rental_per_vehicle": nguyen nhan la xe dang co hop dong nhung trang thai bi sua thanh "Dang ranh". Da sua du lieu, them chot chan o database (khong cho doi trang thai xe lech voi hop dong),
    o sua xe hien "Dang thue" (khoa) khi xe con hop dong, va thong bao loi nay bang tieng Viet.
11. O ngay co bieu tuong lich + chu goi y "Chon ngay"; bang gia khong con tu dien ngay.
