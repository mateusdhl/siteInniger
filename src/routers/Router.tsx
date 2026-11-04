import { createBrowserRouter } from "react-router-dom";

import Home from "../componentes/home/Home";
import Login from "../componentes/auth/Login";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <Home />,
  },
  {
    path: "/login",
    element: <Login />,
  },
  {
    path: "/admin/login",
    element: <Login />,
  },
]);