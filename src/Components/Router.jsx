import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import IntroPage from "../Pages/wedding-platform/IntroPage";
import MyPageLogin from "../Pages/wedding-platform/MyPageLogin";
import MyPageDashboard from "../Pages/wedding-platform/MyPageDashboard";
import InvitationView from "../Pages/wedding-platform/InvitationView";
import InvitationVideoView from "../Pages/wedding-platform/InvitationVideoView";
import AdminCustomerCreate from "../Pages/wedding-platform/AdminCustomerCreate";
import MarketPage from "../Pages/market/MarketPage";
import LedgerPage from "../Pages/ledger/LedgerPage";
import { RouteMeta } from "../utils/pageMeta";

export default function Router() {
    return (
        <BrowserRouter>
            <RouteMeta />
            <Routes>
                {/* 인덱스는 시장 페이지로 */}
                <Route path="/" element={<Navigate to="/market" replace />} />

                {/* 서비스 소개 */}
                <Route path="/intro" element={<IntroPage />} />

                {/* 고객 마이페이지 */}
                <Route path="/mypage/login" element={<MyPageLogin />} />
                <Route path="/mypage" element={<MyPageDashboard />} />

                {/* 공개 청첩장 / 식전영상 (고객별 slug) */}
                <Route path="/invite/:slug" element={<InvitationView />} />
                <Route path="/invite/video/:slug" element={<InvitationVideoView />} />

                {/* 관리자 계정 발급 */}
                <Route path="/admin/wedding" element={<AdminCustomerCreate />} />

                {/* 시장 페이지: 탭 '시장 심리'(VIX · 공포탐욕지수 · MDD) / '연도별 수익률' */}
                <Route path="/market" element={<MarketPage tab="sentiment" />} />
                <Route path="/market-sentiment" element={<MarketPage tab="sentiment" />} />
                <Route path="/market/returns" element={<MarketPage tab="returns" />} />
                <Route path="/market/marketcap" element={<MarketPage tab="marketcap" />} />
                <Route path="/market/calculator" element={<MarketPage tab="calculator" />} />
                <Route path="/market/backtest" element={<MarketPage tab="backtest" />} />
                <Route path="/market/etf" element={<MarketPage tab="etf" />} />
                <Route path="/market/pension" element={<MarketPage tab="pension" />} />
                <Route path="/market/quotes" element={<MarketPage tab="quotes" />} />

                {/* 연금 계산: 시장 페이지 탭으로 옮김 */}
                <Route path="/pension" element={<Navigate to="/market/pension" replace />} />

                {/* 가계부 (지금은 브라우저에만 저장) */}
                <Route path="/ledger" element={<LedgerPage />} />

                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </BrowserRouter>
    );
}
