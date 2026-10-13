# AI 실시간 양방향 통역 (한국어 ⇄ 스페인어)

🎤 버튼을 누르고 말하다가, 🎤를 다시 눌러 끄면 번역합니다.
OpenAI Whisper가 말한 언어(한국어/스페인어)를 자동으로 알아보고, 한국어면 스페인어로, 스페인어면 한국어로 번역합니다.

## 실행 방법

1. Node.js 18 이상을 설치합니다.
2. OpenAI API 키를 만듭니다: https://platform.openai.com/api-keys
3. `.env.example`을 `.env`로 복사하고 `OPENAI_API_KEY`를 채웁니다.
4. 실행합니다.

```bash
cd interpreter
npm start
```

5. 컴퓨터 브라우저에서 http://localhost:3000 을 엽니다. (localhost는 마이크가 허용됩니다.)

## iPhone에서 쓰기

마이크는 `https://` 주소에서만 켜집니다. 두 가지 방법이 있습니다.

- **임시로 쓰기:** 컴퓨터에서 서버를 켠 채 터널로 https 주소를 만듭니다.
  `cloudflared tunnel --url http://localhost:3000` 을 실행하면 나오는 `https://...trycloudflare.com` 주소를 iPhone Safari에서 엽니다.
- **계속 쓰기:** Render, Railway, Fly.io 같은 곳에 이 폴더를 배포합니다.
  시작 명령은 `npm start`, 환경 변수는 `OPENAI_API_KEY`(필수)와 `ACCESS_CODE`(권장)를 설정합니다.

주소가 공개되면 누구나 내 API 키로 번역할 수 있으니, 인터넷에 올릴 때는 `ACCESS_CODE`를 꼭 설정하세요.
설정하면 처음 열 때 코드를 한 번 입력합니다.

## 알아둘 점

- 🎤를 끈 뒤 인식과 번역에 보통 2~4초 걸립니다. 말하는 도중에 실시간으로 글자가 나오지는 않습니다.
- 한국어와 스페인어가 아닌 언어로 말하면 안내 문구가 나옵니다.
- 음성 인식(Whisper)과 번역 모두 OpenAI 사용량에 따라 요금이 부과됩니다.
