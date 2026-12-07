// 게임사 바로가기 주소 · gamewatch-extension.zip 안 providers.js의 urls를 그대로 옮긴 목록입니다.
// 주소를 바꿀 때는 확장프로그램 providers.js를 먼저 고치고 이 파일의 값도 함께 맞춰 주세요.
// payment가 빈 문자열인 게임사는 결제내역 버튼을 표시하지 않습니다.
export const gameLinks=[
 {id:'nexon',name:'넥슨',login:'https://pcbang.nexon.com/Account/LogOn?ReturnUrl=%2FMyPC%2FShop%2FProduct',balance:'https://pcbang.nexon.com/MyPC/Shop/Product',payment:'https://pcbang.nexon.com/MyPC/Shop/Payment'},
 {id:'riot',name:'라이엇',login:'https://pcbang.kr.riotgames.com/',balance:'https://pcbang.kr.riotgames.com/my-pc-bang/usage-status/payment-and-billing',payment:'https://pcbang.kr.riotgames.com/my-pc-bang/usage-status/payment-and-billing/payment-history?scrolltop=false'},
 {id:'kakao',name:'카카오게임즈',login:'https://pcbang.kakaogames.com/Account/Login.aspx?ReturnUrl=%2FmyPC%2FCoin_Management.aspx',balance:'https://pcbang.kakaogames.com/myPC/Coin_Management.aspx',payment:'https://pcbang.kakaogames.com/myPC/paymentList.aspx'},
 {id:'blizzard',name:'블리자드',login:'https://cafe.battle.net/home',balance:'https://cafe.battle.net/home',payment:''},
 {id:'nc',name:'엔씨',login:'https://pcbang.plaync.com/',balance:'https://pcbang.plaync.com/',payment:'https://pcbang.plaync.com/product/history/charge'},
 {id:'webzen',name:'웹젠',login:'https://pcbang.webzen.co.kr/login',balance:'https://pcshop.webzen.co.kr/MyPCBangInfo/UseInfo',payment:'https://pcshop.webzen.co.kr/History/PurchaseHistory'},
 {id:'smilegate',name:'스마일게이트',login:'https://pcbang.smilegatemegaport.com/common/login.do?target=/mypcbang/mypcbang.do',balance:'https://pcbang.smilegatemegaport.com/mypcbang/mypcbang.do',payment:'https://pcbang.smilegatemegaport.com/mypcbang/paymentHistory.do'},
 {id:'neowiz',name:'네오위즈',login:'https://pcbang.pmang.com/',balance:'https://pcbang.pmang.com/inventory',payment:'https://pcbang.pmang.com/inventory/buy_cancel_list'},
 {id:'playwith',name:'플레이위드',login:'https://www.playwithzone.com/Account/LogOn',balance:'https://www.playwithzone.com/MyPC/RTime',payment:'https://www.playwithzone.com/MyPC/Payments'},
 {id:'gravity',name:'그라비티',login:'https://pcbang.gnjoy.com/index.asp',balance:'https://pcbang.gnjoy.com/index.asp',payment:''},
 {id:'hanbit',name:'한빛온',login:'https://www.hanbiton.com/home/default.aspx',balance:'https://www.hanbiton.com/home/default.aspx',payment:''},
 {id:'hangame',name:'한게임',login:'https://pcbang.hangame.com/login.nhn?m=loginForm',balance:'https://pcbang.hangame.com/billing.nhn?pos=PayManage&pdtCode=K_TCOIN',payment:'https://pcbang.hangame.com/billing.nhn?pos=RecentPay'},
 {id:'mgame',name:'엠게임',login:'https://pcbang.mgame.com/',balance:'https://pcbang.mgame.com/',payment:''},
 {id:'netmarble',name:'넷마블',login:'https://pcbang.netmarble.net/',balance:'https://pcbang.netmarble.net/',payment:'https://pcbang.netmarble.net/'},
];
