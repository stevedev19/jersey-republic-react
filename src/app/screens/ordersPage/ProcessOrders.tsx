import React from "react";
import { Box, Stack } from "@mui/material";
import Button from "@mui/material/Button";
import TabPanel from "@mui/lab/TabPanel";
import { useTranslation } from "react-i18next";

import { useSelector } from "react-redux";
import { createSelector } from "reselect";
import { retrieveProcessOrders } from "./selector";
import { Messages, getImageUrl } from "../../../lib/config";
import { Order, OrderItem, OrderUpdateInput } from "../../../lib/types/order";
import { Product } from "../../../lib/types/product";
import { useGlobals } from "../../hooks/useGlobals";
import { T } from "../../../lib/types/common";
import { OrderStatus } from "../../../lib/enums/order.enum";
import OrderService from "../../services/OrderService";
import { sweetErrorHandling } from "../../../lib/sweetAlert";
import OrdersEmptyState from "./OrdersEmptyState";

/* REDUX SLICE & SELECTOR*/
// setPopularDishes reducer orqali setPopularDishes kommandasini hosil qilayapmiz
const pausedProcessRetriever = createSelector(
  retrieveProcessOrders,
  (processOrders) => ({ processOrders })
);

interface ProcessOrdersProps {
  setValue: (input: string) => void;
}

export default function ProcessOrders(props:ProcessOrdersProps) {
  const {setValue} = props;
  const {authMember, setOrderBuilder} = useGlobals();
  const { t } = useTranslation();

  const { processOrders } = useSelector(pausedProcessRetriever);
  const safeProcessOrders = Array.isArray(processOrders) ? processOrders : [];

  /**HANDLERS  */

  const finishOrderHandler = async (e: T)=>{
    try{
      if(!authMember) throw new Error(Messages.error2)
        //PAYMENT PROCESS

      const orderId = e.target.value;
      const input: OrderUpdateInput = {
       orderId: orderId,
        orderStatus: OrderStatus.FINISH,
      }

      const confirmation = window.confirm(t("orders.confirmReceived"))
      if(confirmation){
        const order = new OrderService()
        await order.updateOrder(input);
         setValue("3")
        setOrderBuilder(new Date())
      }

    }catch(err){
     console.log(err);
     sweetErrorHandling(err).then();
    }
  }

  return (
    <TabPanel value={"2"}>
      <Stack>
        {safeProcessOrders.map((order: Order) => {
          const orderItems = Array.isArray(order?.orderItems) ? order.orderItems : [];
          const productList = Array.isArray(order?.productData) ? order.productData : [];
          return (
            <Box key={order._id} className="order-main-box">
              <Box className="order-box-scroll">
                 {orderItems.map((item: OrderItem) => {
                  const product = productList.find(
                    (ele: Product) => item.productId === ele._id
                  );
                  
                  // Skip rendering if product is not found
                  if (!product || !product.productImages || product.productImages.length === 0) {
                    return null;
                  }
                  
                  const imagePath = product.productImages && product.productImages.length > 0 
                    ? (product.productImages[0].startsWith('http') 
                        ? product.productImages[0] 
                        : getImageUrl(product.productImages[0]))
                    : '/img/noimage-list.svg';
                  return (
                    <Box key={item._id} className="orders-name-price">
                      <img
                        src={imagePath}
                        className={"order-dish-img"}
                        alt={product.productName || ""}
                      />
                      <p className="title-dish">
                        {product.productName || t("common.unknownProduct")}
                        {item.itemSize ? ` (${item.itemSize})` : ""}
                      </p>
                      <Box className="price-box">
                        <p>${item.itemPrice}</p>
                        <img src="/icons/close.svg" alt="" />
                        <p>{item.itemQuantity}</p>
                        <img src="/icons/pause.svg" alt="" />
                         <p style={{ marginLeft: "15px" }}>
                          ${item.itemQuantity * item.itemPrice}
                        </p>
                      </Box>
                    </Box>
                  );
                })}
              </Box>

              <Box className="total-price-box">
                <Box className="box-total">
                  <p>{t("orders.productPrice")}</p>
                  <p>${order.orderTotal - order.orderDelivery}</p>
                  <img src="/icons/plus.svg" style={{ marginLeft: "20px" }} alt="" />
                  <p>{t("orders.deliveryCost")}</p>
                  <p>${order.orderDelivery}</p>
                  <img src="/icons/pause.svg" style={{ marginLeft: "20px" }} alt="" />
                  <p>{t("orders.total")}</p>
                  <p>${order.orderTotal}</p>
                </Box>
                <Box className="order-card-actions">
                  <Button
                    value={order._id}
                    variant="contained"
                    color="secondary"
                    className="verify-button"
                    onClick={finishOrderHandler}
                  >
                    {t("orders.verify")}
                  </Button>
                </Box>
              </Box>
            </Box>
          );
        })}

        {safeProcessOrders.length === 0 && <OrdersEmptyState />}
      </Stack>
    </TabPanel>
  );
}