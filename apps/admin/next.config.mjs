/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@oddly/shared"],
  distDir: process.env.STUDIO_LOCAL_OLLAMA === "1" ? ".next-local-studio" : ".next",
};

export default nextConfig;
