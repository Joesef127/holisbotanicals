import React from "react";
import { useSeoMeta } from "../hooks/useSeoMeta";
import { usePackages } from "../hooks/usePackages";
import { getLowestPackagePrice } from "../lib/data";
import { PAGE_URLS, generateProductSchema, SITE_CONFIG } from "../lib/seo";
import HeroSection from "@/components/prostanone/HeroSection";
import TrustBar from "@/components/prostanone/TrustBar";
import ProblemSection from "@/components/prostanone/ProblemSection";
import ProductSection from "@/components/prostanone/ProductSection";
import BenefitsSection from "@/components/prostanone/BenefitsSection";
import IngredientsSection from "@/components/prostanone/IngredientsSection";
import TestimonialsSection from "@/components/prostanone/TestimonialsSection";
import PricingSection from "@/components/prostanone/PricingSection";
import FAQSection from "@/components/prostanone/FAQSection";
import FinalCTA from "@/components/prostanone/FinalCTA";
import ProstanoneComplianceNotice from "@/components/prostanone/ProstanoneComplianceNotice";

const Prostanone: React.FC = () => {
    const { packages } = usePackages("prostanone");
    const lowestPrice = getLowestPackagePrice(packages);
    const highestPrice =
        packages.length > 0
            ? packages.reduce((max, p) => (p.price > max ? p.price : max), packages[0].price)
            : null;
    const priceRangeText =
        lowestPrice !== null && highestPrice !== null
            ? lowestPrice === highestPrice
                ? ` From ₦${lowestPrice.toLocaleString("en-NG")}.`
                : ` ₦${lowestPrice.toLocaleString("en-NG")} - ₦${highestPrice.toLocaleString("en-NG")}.`
            : "";

    useSeoMeta(
        {
            title: "Prostanone Supplement - Natural Prostate Health Formula",
            description:
                `Prostanone - NAFDAC certified natural prostate supplement with proven ingredients. Improve urinary flow, reduce nighttime bathroom visits, and support prostate wellness.${priceRangeText}`,
            keywords: [
                "Prostanone supplement",
                "prostate health formula",
                "natural prostate treatment",
                "NAFDAC certified supplement",
                "urinary health supplement",
                "prostate ingredients",
                "buy prostate supplement",
            ],
            url: PAGE_URLS.prostanone,
            image: SITE_CONFIG.logo,
            imageAlt: "Prostanone Premium Prostate Health Formula",
            type: "product",
        },
        {
            schema: generateProductSchema({
                name: "Prostanone Premium Prostate Health Formula",
                description:
                    "NAFDAC certified 100% natural herbal supplement designed to improve prostate health and urinary function.",
                brand: "Prostanone",
                manufacturer: "Holis Botanical Gardens",
                image: SITE_CONFIG.logo,
                price: lowestPrice ?? undefined,
                currency: "NGN",
                availability: "https://schema.org/InStock",
            }),
        },
    );
    return (
        <div className="overflow-x-hidden">
            <HeroSection />
            <TrustBar />
            <ProblemSection />
            <ProductSection />
            <BenefitsSection />
            <IngredientsSection />
            <TestimonialsSection />
            <PricingSection />
            <FAQSection />
            <FinalCTA />
            <ProstanoneComplianceNotice />
        </div>
    );
};

export default Prostanone;
