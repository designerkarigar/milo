import styled from "styled-components";

export const StyledTestimonial = styled.div`
  width: 100%;
  height: fit-content;
  display: flex;
  flex-direction: column;
  justify-content: space-evenly;
  align-items: center;
  background-color: #4d565d;
  background-color: white;
  padding: 30px 0px;
  position: relative;

  .test-main-con {
    position: relative;
    width: 100%;
    height: fit-content;
    display: flex;
    flex-direction: column;
    justify-content: space-evenly;
    align-items: center;
    background-color: #4d565d;
    margin: 50px 0px;
    padding: 30px 10px;
    position: relative;
    min-height: 80vh;
    height: auto;
    background-repeat: no-repeat;
    background-size: cover;
  }

  .test-heading {
    color: white;
    width: 70%;
    z-index: 2;
  }

  .test-heading h2 {
    font-family: Quicksand;
    text-align: center;
    font-size: 3rem;
    z-index: 2;
  }

  /* Fluid: the fixed min-widths (1110 / 795 / 623px) were wider than the screen at some sizes and got clipped. */
  .test-logo-con {
    display: flex;
    flex-direction: row;
    align-items: baseline;
    width: min(1110px, 90%);
    justify-content: space-evenly;
    margin: 40px 0px;
    z-index: 2;
  }
  .test-shade {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background-color: rgba(0, 102, 186, 0.5);
    z-index: 1;
  }

  .test-logo {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    width: 30%;
    z-index: 2;
  }

  .test-logo img,
  .test-logo .test-icon {
    width: 100px;
    height: 100px;
    color: white;
    z-index: 3;
  }

  .logo-heading-numeric {
    color: #ffcc42;
    font-size: 2.5rem;
    z-index: 2;
    font-family: Quicksand;
  }

  .logo-heading {
    color: white;
    font-size: 1.7rem;
    text-align: center;
    z-index: 2;
    font-family: Quicksand;
  }

  .test-text-con {
    width: 40%;
    line-height: 1.6;
    font-size: 1.3rem;
    text-align: center;
    line-height: 1.5;
    z-index: 3;
    font-family: Quicksand;
  }

  .test-text {
    color: white;
    font-style: italic;
  }

  .test-quotes-con {
    display: flex;
    flex-direction: row;
    justify-content: space-around;
    align-items: center;
    width: 90%;
    margin-top: 40px;
    gap: 30px;
    z-index: 3;
    flex-wrap: wrap;
  }

  .test-quote {
    flex: 1;
    min-width: 250px;
    max-width: 350px;
    background-color: rgba(255, 255, 255, 0.15);
    backdrop-filter: blur(10px);
    border-radius: 15px;
    padding: 25px 20px;
    text-align: center;
    z-index: 3;
  }

  .test-quote-text {
    color: white;
    font-style: italic;
    font-size: 1.1rem;
    line-height: 1.5;
    margin: 0;
    font-family: Quicksand;
  }

  .by {
    color: #00acc6;
    font-size: 20px;
    font-weight: 900;
    font-style: italic;
  }

  .by::before {
    content: "";
  }

  .test-bg-img {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 0;
    width: 100%;
    height: 100%;
    min-height: 100%;
    object-fit: cover;
  }

  .bg-img img {
    width: 100%;
  }

  @media (max-width: 1000px) {
    .logo-heading-numeric {
      font-size: 2rem;
    }

    .logo-heading {
      font-size: 1.3rem;
    }

    .test-text-con {
      width: 70%;
    }
  }

  @media (max-width: 700px) {
    .test-heading {
      width: 90%;
    }

    .test-quotes-con {
      flex-direction: column;
      width: 85%;
      gap: 20px;
    }

    .test-quote {
      max-width: 100%;
      width: 100%;
    }
  }

  @media (max-width: 600px) {
    .test-logo-con {
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }

    .test-heading {
      width: 90%;
    }
    .test-text-con {
      width: 90%;
      row-gap: 70px;
    }

    .test-quotes-con {
      flex-direction: column;
      width: 90%;
      gap: 20px;
      margin-top: 30px;
    }

    .test-quote {
      max-width: 100%;
      width: 100%;
      padding: 20px 15px;
    }

    .test-quote-text {
      font-size: 1rem;
    }

    .test-logo img,
    .test-logo .test-icon {
      display: none;
    }

    .test-heading h2 {
      font-size: 2rem;
    }
  }
`;
