## Mini Workspace (PWA)

정적 파일만으로 동작하는 **설치형 웹앱(PWA)** 입니다.  
Todo / Notes / Focus Timer가 **브라우저 로컬스토리지에 저장**됩니다.

### 구성 파일

- `index.html` / `style.css` / `script.js`: 앱
- `manifest.webmanifest`: 설치(앱 아이콘/이름/시작 URL)
- `sw.js` / `pwa.js`: 오프라인 캐시 + 서비스 워커 등록
- `icon.svg` / `favicon.svg`: 아이콘

### GitHub Pages로 배포

1) GitHub에 새 레포를 만들고 이 폴더 내용을 전부 커밋/푸시  
2) 레포 → **Settings → Pages**
   - **Source**: Deploy from a branch
   - **Branch**: `main` / `(root)` 선택 → Save
3) 잠시 후 Pages 주소가 생성됩니다.

### 설치(앱처럼 실행)

1) Edge/Chrome에서 GitHub Pages 주소로 접속  
2) 주소창의 **Install app / 앱 설치** 버튼으로 설치  
3) 설치 후 **시작메뉴/바탕화면에 아이콘**이 생기고, 실행하면 앱 창으로 열립니다.

### 로컬 실행 (중요)

PWA(서비스 워커/설치)는 보통 `file://`(더블클릭)에서 제한이 있어요.  
로컬 테스트는 간단 서버로 여는 걸 권장합니다.

예) Python이 있다면:

```bash
python -m http.server 5173
```

그 다음 `http://localhost:5173` 로 접속하세요.

