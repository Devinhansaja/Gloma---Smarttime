import Nav from "@/components/layout/Nav";
import Footer from "@/components/layout/Footer";
import Preloader from "@/components/layout/Preloader";
import MotionProvider from "@/components/motion/MotionProvider";
import CoreStage from "@/components/three/CoreStage";
import Hero from "@/components/sections/Hero";
import Manifesto from "@/components/sections/Manifesto";
import Ecosystem from "@/components/sections/Ecosystem";
import Solutions from "@/components/sections/Solutions";
import Platforms from "@/components/sections/Platforms";
import Innovation from "@/components/sections/Innovation";
import WhyGloma from "@/components/sections/WhyGloma";
import About from "@/components/sections/About";
import Faq from "@/components/sections/Faq";
import FinalCta from "@/components/sections/FinalCta";

export default function Home() {
  return (
    <>
      <Preloader />
      <CoreStage />
      <Nav />
      <main id="main">
        <Hero />
        <Manifesto />
        <Ecosystem />
        <Solutions />
        <Platforms />
        <Innovation />
        <WhyGloma />
        <About />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
      <MotionProvider />
    </>
  );
}
