import "./home.css";
import AnnouncementBar from "./AnnouncementBar";
import Header from "./Header";
import Hero from "./Hero";
import Benefits from "./Benefits";
import Categories from "./Categories";
import FeaturedProducts from "./FeaturedProducts";
import Manifesto from "./Manifesto";
import Editorial from "./Editorial";
import Newsletter from "./Newsletter";
import Footer from "./Footer";

export default function Home() {
  return <div className="inniger-home">
    <AnnouncementBar /><Header />
    <main>
      <Hero /><Benefits /><Categories /><FeaturedProducts />
      <Manifesto /><Editorial /><Newsletter />
    </main>
    <Footer />
  </div>;
}
