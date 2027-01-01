---
sidebar_position: 1
---

# 10.1 UART (serieel)

**UART** is de techniek waarmee twee chips tekst uitwisselen over twee draadjes: `TX` om te zenden, `RX` om te ontvangen. Het is dezelfde communicatie die op de Arduino achter de seriële monitor zat. Met HAL stel je hem zelf in.

## De pinnen

Het programma in `src/main.c` bestaat uit drie functies. De eerste zet de pinnen van `USART1` klaar: `PA9` (`TX`) en `PA10` (`RX`).

```c
#include "stm32f1xx_hal.h"
#include <string.h>

UART_HandleTypeDef huart;

void uart_pinnen(void) {
  __HAL_RCC_GPIOA_CLK_ENABLE();

  GPIO_InitTypeDef tx = {0};
  tx.Pin = GPIO_PIN_9;
  tx.Mode = GPIO_MODE_AF_PP;
  tx.Speed = GPIO_SPEED_FREQ_HIGH;
  HAL_GPIO_Init(GPIOA, &tx);

  GPIO_InitTypeDef rx = {0};
  rx.Pin = GPIO_PIN_10;
  rx.Mode = GPIO_MODE_INPUT;
  HAL_GPIO_Init(GPIOA, &rx);
}
```

`GPIO_MODE_AF_PP` is nieuw: `AF` staat voor *alternate function*. Je geeft `PA9` niet aan jezelf, maar aan de UART-hardware. Die "neemt de pin over" om er bits uit te sturen.

## De UART instellen

De tweede functie stelt de UART zelf in:

```c
void uart_setup(void) {
  __HAL_RCC_USART1_CLK_ENABLE();
  huart.Instance = USART1;
  huart.Init.BaudRate = 115200;
  huart.Init.WordLength = UART_WORDLENGTH_8B;
  huart.Init.StopBits = UART_STOPBITS_1;
  huart.Init.Parity = UART_PARITY_NONE;
  huart.Init.Mode = UART_MODE_TX_RX;
  HAL_UART_Init(&huart);
}
```

Je stelt de snelheid (baud) en het formaat in, en `HAL_UART_Init()` zet alles klaar. Ook de UART heeft een eigen klok.

#### Meerdere UART's

De Blue Pill heeft er drie: `USART1`, `USART2` en `USART3`. Je stelt ze elk los in (elk met zijn eigen pinnen en klok). Zo kun je tegelijk met je computer praten via de ene, en met bijvoorbeeld een GPS-module via de andere. Op de Arduino Uno kan dat niet: die heeft er maar één.

## Zenden

De derde functie is `main()`. Die stuurt elke seconde een regel tekst:

```c
int main(void) {
  HAL_Init();
  uart_pinnen();
  uart_setup();

  char tekst[] = "Hallo vanaf de STM32\r\n";

  while (1) {
    HAL_UART_Transmit(&huart, (uint8_t *)tekst, strlen(tekst), 100);
    HAL_Delay(1000);
  }
}
```

`HAL_UART_Transmit()` stuurt een rijtje bytes, hier de tekst. Sluit een USB-naar-serieel-adapter op `PA9`/`PA10` aan en open een seriële monitor op **115200** om de tekst te zien.

## Controlevraag

Je wilt ook met een GPS-module praten, via `USART2`. Die zit op `PA2` (`TX`) en `PA3` (`RX`). Welke twee klokken zet je aan, en in welke modus zet je `PA2`?

<details>
<summary>Antwoord</summary>

De klok van de UART zelf, `__HAL_RCC_USART2_CLK_ENABLE()`, en die van poort A, `__HAL_RCC_GPIOA_CLK_ENABLE()`. `PA2` zet je op `GPIO_MODE_AF_PP`: niet jouw code stuurt die pin aan, maar de UART-hardware.

</details>
