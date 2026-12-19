import { Footer } from "@infinidream/shared/components/footer/footer";

export const StudioFooter = () => (
  <Footer
    repo="studio"
    commit={import.meta.env.VITE_COMMIT_REF}
    branch={import.meta.env.VITE_BRANCH}
    buildDate={import.meta.env.VITE_BUILD_DATE}
    socialIconScale={0.66}
  />
);
